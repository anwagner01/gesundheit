<?php
declare(strict_types=1);
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors','0');
function respond($data, $code=200) {
    if (($_GET['watch']??'')==='2') {
        header('Content-Type: text/plain; charset=utf-8');
        http_response_code($code);
        if (!empty($data['saved'])) echo 'Aktive Energie gespeichert.';
        else echo $data['error']??'Übertragung fehlgeschlagen. Bitte den aktuellen Kurzbefehl installieren.';
        exit;
    }
    http_response_code($code);
    echo json_encode($data);
    exit;
}
$shared=getenv('FIT_MODE')==='family';
if (!$shared && getenv('FIT_MODE') !== 'private') respond(['demo'=>true]);
if (!$shared)
session_start(['cookie_httponly'=>true,'cookie_samesite'=>'Strict','cookie_secure'=>getenv('FIT_HTTPS')==='1','use_strict_mode'=>true]);
$in = [];
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    if ($_SERVER['REQUEST_METHOD']!=='POST' || ($_SERVER['HTTP_X_FIT']??'')!=='1') respond([],403);
    $in=json_decode(file_get_contents('php://input',false,null,0,4194304),true);
    if (!is_array($in)) respond([],400);
}
if (!$shared && isset($in['logout'])) {
    session_destroy();
    respond([]);
}
if (!$shared && isset($in['login'])) {
    $user=$in['login'];
    $secret=in_array($user,['Andy','Josi'],true)?getenv('FIT_'.strtoupper($user)):false;
    if (!$secret || !is_string($in['password']??null) || !hash_equals($secret,$in['password'])) {
        sleep(1);
        respond(['error'=>'Anmeldung fehlgeschlagen.'],401);
    }
    session_regenerate_id(true);
    $_SESSION=['user'=>$user];
}
$user=$shared ? ($_GET['profile']??'Andy') : ($_SESSION['user']??null);
if ($shared && !in_array($user,['Andy','Josi'],true)) respond([],400);
if (!$user) respond(['locked'=>true]);
$db=new PDO('sqlite:'.dirname(__DIR__).'/data/fit.sqlite');
$db->exec('CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, body TEXT, version INTEGER)');
$db->exec('BEGIN IMMEDIATE');
$get=$db->prepare('SELECT body,version FROM profiles WHERE name=?');
$out=['user'=>$user,'shared'=>$shared];
function validDay($day) {
    return is_string($day) && preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day) && date('Y-m-d',strtotime($day) ?: 0)===$day;
}
function validNumber($n) {
    return $n===null || ((is_int($n)||is_float($n)) && $n>=0 && $n<=1000000);
}
function validateEntries($rows,$keys) {
    if (!is_array($rows) || !array_is_list($rows)) respond([],422);
    foreach ($rows as $item) {
        if (!is_array($item) || !validDay($item['day']??null) || !is_string($item['name']??'')) respond([],422);
        foreach ($keys as $k) if (!validNumber($item[$k]??null)) respond([],422);
    }
}
if (isset($in['family'])) validateEntries($in['family'],[]);
if (isset($in['personal'])) {
    $data=$in['personal'];
    if (isset($data['body'])) {
        $body=$data['body'];
        if (!in_array($body['sex']??null,['f','m'],true)) respond([],422);
        foreach (['age'=>[18,120],'height'=>[80,250],'pal'=>[1,2.5]] as $key=>[$min,$max]) {
            $number=$body[$key]??null;
            if (!validNumber($number)||$number<$min||$number>$max) respond([],422);
        }
    }
    validateEntries($data['logs']??null,['kg','steps','min','active']);
    validateEntries($data['food']??[],['amount','kcal','fat','carbs','protein','planId','pendingRecipe','estimated']);
    if (!is_array($data['goals']??null) || count($data['goals'])!==3 || !validNumber($data['base']??null)) respond([],422);
    foreach ($data['goals'] as $g) if (!validNumber($g)) respond([],422);
}
if ($shared) {
    foreach (['Andy','Josi'] as $profile) {
        $db->prepare('INSERT OR IGNORE INTO profiles VALUES (?,?,0)')->execute([$profile,'{"logs":[],"goals":[null,null,null],"food":[]}']);
    }
}

foreach (['personal'=>$user,'family'=>'family'] as $key=>$name) {
    $get->execute([$name]);
    $row=$get->fetch();
    $version=(int)($row['version']??0);
    $value=json_decode($row['body']??'null',true);
    if ($key==='personal' && isset($_GET['watch'])) {
        $day=$in['day']??null;
        $now=new DateTimeImmutable('now',new DateTimeZone('Europe/Berlin'));
        $shortcut=$day==='today';
        if ($shortcut) $day=$now->format('Y-m-d');
        $energy=$in['active']??null;
        if (is_string($energy)) {
            if ($shortcut) $energy=preg_replace('/\s*kcal$/iu','',trim($energy));
            $energy=preg_replace('/[\s\x{00a0}\x{202f}]/u','',$energy);
            if (str_contains($energy,',')) $energy=str_replace(',','.',str_replace('.','',$energy));
        }
        if ($shortcut) {
            $unit=strtolower(trim((string)($in['unit']??'')));
            if (!is_numeric($energy) || $energy<=0 || !in_array($unit,['kcal','cal','kilocalories','kilokalorien','kj','kilojoules','kilojoule'],true)) {
                respond(['error'=>'Keine aktiven Kalorien oder unbekannte Einheit. Health-Zugriff und Einheit prüfen.'],422);
            }
            if (in_array($unit,['kj','kilojoules','kilojoule'],true)) $energy=(float)$energy/4.184;
        }
        if (!$shared || !isset($_GET['profile']) || !validDay($day) || !is_numeric($energy) || $energy<0 || $energy>50000) respond(['error'=>'Datum und aktive kcal prüfen'],422);
        $logs=$value['logs'];
        $index=array_search($day,array_column($logs,'day'),true);
        if ($index===false) $index=count($logs);
        $logs[$index]=array_merge($logs[$index]??[],['day'=>$day,'active'=>round((float)$energy),'watch'=>true,'synced'=>$now->format(DATE_ATOM)]);
        if ($logs===$value['logs']) respond(['saved'=>true,'day'=>$day,'profile'=>$user]);
        $value['logs']=$logs;
        $db->prepare('UPDATE profiles SET body=?, version=version+1 WHERE name=?')->execute([json_encode($value),$user]);
        $db->exec('COMMIT');
        respond(['saved'=>true,'day'=>$day,'profile'=>$user]);
    }
    if (isset($in[$key])) {
        if (($in[$key.'Version']??null)!==$version) respond(['error'=>'Daten wurden inzwischen geändert. Bitte neu laden.'],409);
        $value=$in[$key];
        $db->prepare('INSERT OR REPLACE INTO profiles VALUES (?,?,?)')->execute([$name,json_encode($value),++$version]);
    }
    $out[$key]=$value;
    $out[$key.'Version']=$version;
}
$db->exec('COMMIT');
if (getenv('FIT_RECIPE_URL')) {
    try {
        $context=stream_context_create(['http'=>['timeout'=>3,'follow_location'=>0]]);
        $plan=json_decode(file_get_contents(getenv('FIT_RECIPE_URL'),false,$context),true,512,JSON_THROW_ON_ERROR);
        if (!isset($plan['recipes'],$plan['meals'])) throw new RuntimeException();
        $out['recipes']=$plan['recipes'];
        $recipes=array_column($plan['recipes'],null,'id');
        $out['meals']=array_map(fn($m)=>$m+($recipes[$m['id']]??[]),$plan['meals']);
    } catch (Throwable $e) { $out['offline']=true; }
}
// Finalize incomplete snapshots once. Never recalculate previously recorded meals.
if (isset($recipes) && !empty($out['personal']['food'])) {
    $completed=$out['personal'];
    foreach ($completed['food'] as $i=>$meal) {
        $recipeId=$meal['pendingRecipe']??null;
        $dish=$recipes[$recipeId]??null;
        if (!$dish || !isset($dish['kcal'],$dish['protein'],$dish['carbs'],$dish['fat'])) continue;
        foreach (['kcal','protein','carbs','fat'] as $key) $meal[$key]??=(float)$dish[$key];
        $meal['estimated']=(int)$dish['estimated'];
        unset($meal['pendingRecipe']);
        $completed['food'][$i]=$meal;
    }
    if ($completed!==$out['personal']) {
        $finish=$db->prepare('UPDATE profiles SET body=?,version=version+1 WHERE name=? AND version=?');
        $finish->execute([json_encode($completed),$user,$out['personalVersion']]);
        if ($finish->rowCount()) {
            $out['personal']=$completed;
            $out['personalVersion']++;
        }
    }
}
respond($out);
