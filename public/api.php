<?php
declare(strict_types=1);
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors','0');
function respond($data, $code=200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}
if (getenv('FIT_MODE') !== 'private') respond(['demo'=>true]);
session_start(['cookie_httponly'=>true,'cookie_samesite'=>'Strict','cookie_secure'=>getenv('FIT_HTTPS')==='1','use_strict_mode'=>true]);
$in = [];
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    if ($_SERVER['REQUEST_METHOD']!=='POST' || ($_SERVER['HTTP_X_FIT']??'')!=='1') respond([],403);
    $in=json_decode(file_get_contents('php://input',false,null,0,131072),true);
    if (!is_array($in)) respond([],400);
}
if (isset($in['logout'])) {
    session_destroy();
    respond([]);
}
if (isset($in['login'])) {
    $user=$in['login'];
    $secret=in_array($user,['Andy','Josi'],true)?getenv('FIT_'.strtoupper($user)):false;
    if (!$secret || !is_string($in['password']??null) || !hash_equals($secret,$in['password'])) {
        sleep(1);
        respond(['error'=>'Anmeldung fehlgeschlagen.'],401);
    }
    session_regenerate_id(true);
    $_SESSION=['user'=>$user];
}
$user=$_SESSION['user']??null;
if (!$user) respond(['locked'=>true]);
$db=new PDO('sqlite:'.dirname(__DIR__).'/data/fit.sqlite');
$db->exec('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, body TEXT, version INTEGER)');
$db->exec('BEGIN IMMEDIATE');
$get=$db->prepare('SELECT body,version FROM profiles WHERE name=?');
$out=['user'=>$user];
foreach (['personal'=>$user,'family'=>'family'] as $key=>$name) {
    $get->execute([$name]);
    $row=$get->fetch();
    $version=(int)($row['version']??0);
    $value=json_decode($row['body']??'null',true);
    if (isset($in[$key])) {
        if (($in[$key.'Version']??null)!==$version) respond(['error'=>'Daten wurden inzwischen geändert. Bitte neu laden.'],409);
        $value=$in[$key];
        $db->prepare('INSERT OR REPLACE INTO profiles VALUES (?,?,?)')->execute([$name,json_encode($value),++$version]);
    }
    $out[$key]=$value;
    $out[$key.'Version']=$version;
}
$db->exec('COMMIT');
if (getenv('RECIPE_DSN')) {
    try {
        $recipe=new PDO(getenv('RECIPE_DSN'),getenv('RECIPE_USER'),getenv('RECIPE_PASSWORD'));
        $out['meals']=$recipe->query("SELECT m.plan_date AS day, m.slot, r.title, r.id, m.portions FROM weekly_meals m LEFT JOIN recipes r ON r.id=m.recipe_id WHERE m.plan_date BETWEEN CURDATE()-INTERVAL 14 DAY AND CURDATE()+INTERVAL 28 DAY ORDER BY m.id")->fetchAll(PDO::FETCH_ASSOC);
    } catch (Throwable $e) { $out['offline']=true; }
}
respond($out);
