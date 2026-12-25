<?php
declare(strict_types=1);
header('Content-Type: application/json');
header('Cache-Control: no-store');
ini_set('display_errors','0');
function respond($data, $code=200) {
    if (in_array($_GET['watch']??'', ['2','3','4','5'],true)) {
        header('Content-Type: text/plain; charset=utf-8');
        http_response_code($code);
        if (!empty($data['saved'])) echo $data['message']??'Aktive Energie gespeichert.';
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
function watchError(string $reason, string $message): never {
    // Only log fixed reason codes, never Health data or the request body.
    error_log("watch_import rejected=$reason");
    respond(['error'=>$message],422);
}
// V4 receives the value of one daily Health group as explicitly tagged text.
// This avoids the iOS number conversion used by the former Sum and Round actions.
function dailyWatchEnergy(array $in): float {
    if (($in['day']??null)!=='today' || ($in['unit']??null)!=='kcal') {
        watchError('daily_contract','Tagesfilter oder Einheit fehlt. Bitte V4 prüfen.');
    }
    $groups=$in['groups']??null;
    if (in_array($groups,['0',0],true)) {
        watchError('daily_empty','Keine Messung für heute. Bitte Health-Zugriff prüfen.');
    }
    if (!in_array($groups,['1',1],true)) {
        watchError('daily_count','Kein eindeutiger Tageswert. In „Health-Messungen suchen“ nach Tag gruppieren.');
    }
    $value=$in['active']??null;
    if (!is_string($value) || !str_starts_with($value,'kcal=')) {
        watchError('daily_tag','Der Tageswert ist nicht als Text angekommen. Nichts gespeichert.');
    }
    $amount=preg_replace('/^\h+|\h+$/iuD','',substr($value,5));
    $amount=preg_replace('/\h*(?:kcal|kilokalorien|kilocalories)$/iuD','',$amount);
    if ($amount==='') watchError('daily_blank','Kein Tageswert. Bitte Health-Zugriff prüfen.');
    // Allow unambiguous German/English thousands grouping only with a
    // different decimal mark, or spaces. Do not guess missing decimal places.
    if (preg_match('/^([1-9]\d?)([.,\h])(\d{3})([.,]\d+)?$/uD',$amount,$parts)) {
        $fraction=$parts[4]??'';
        if ($fraction==='' && in_array($parts[2],['.',','],true)) {
            watchError('daily_ambiguous','Dezimal- oder Tausendertrennzeichen unklar. Nichts gespeichert.');
        }
        if ($fraction==='' || $parts[2]!==$fraction[0]) {
            $amount=$parts[1].$parts[3].$fraction;
        }
    }
    if (!preg_match('/^\d+(?:[.,]\d+)?$/D',$amount)) {
        watchError('daily_format','Unbekanntes Format des Health-Tageswerts. Nichts gespeichert.');
    }
    $kcal=(float)str_replace(',','.',$amount);
    if ($kcal<0.5) watchError('daily_zero','Noch keine ganze aktive kcal für heute. Nichts gespeichert.');
    if ($kcal>50000) watchError('daily_range','Schon der gruppierte Health-Wert ist zu groß. Nichts gespeichert.');
    return round($kcal);
}
function watchEnergy(array $in,bool $shortcut): float {
    if (($_GET['watch']??'')==='4') return dailyWatchEnergy($in);
    if (!array_key_exists('active',$in)) watchError('missing','Im Kurzbefehl fehlt das Feld active. Bitte mit der Summe verbinden.');
    $raw=$in['active'];
    if (is_array($raw) && array_is_list($raw) && count($raw)===1) $raw=$raw[0];
    if ($raw===null || $raw===[] || (is_string($raw) && trim($raw)==='')) {
        watchError('empty','Keine Summe erhalten. In Health die heutigen Messungen und die Lesefreigabe für Kurzbefehle prüfen.');
    }
    $unit=$shortcut?($in['unit']??''):'kcal';
    if (!is_string($unit)) watchError('unit_type','Bitte als Einheit kcal wählen.');
    $unit=strtolower(trim($unit));
    $units=['kcal'=>1,'cal'=>1,'kilocalories'=>1,'kilokalorien'=>1,'kj'=>4.184,'kilojoules'=>4.184,'kilojoule'=>4.184];
    if (!isset($units[$unit])) watchError('unit','Einheit fehlt oder ist unbekannt. Bitte kcal wählen.');
    $received=is_string($raw) ? trim($raw) : $raw;
    if (($_GET['watch']??'')==='3') {
        if (!$shortcut || $unit!=='kcal') watchError('contract','Bitte den Kurzbefehl V3 mit kcal verwenden.');
        if (!is_string($raw) && !is_int($raw) && !is_float($raw)) {
            watchError('structure','Eine Liste oder ein Objekt statt einer kcal-Summe empfangen. Nichts gespeichert.');
        }
        // Accept an optional kcal suffix, grouping and a zero-only fractional part.
        // Never reconstruct missing decimal separators or join independent samples.
        $text=preg_replace('/^\h+|\h+$/u','',(string)$raw);
        $text=preg_replace('/\h*(?:kcal|kilokalorien|kilocalories)$/iuD','',$text);
        if (preg_match('/^([1-9]\d?)([.,\h])(\d{3})(?:([.,])0+)?$/uD',$text,$m)
            && $m[2]!==($m[4]??'')) {
            $text=$m[1].$m[3];
        } elseif (preg_match('/^(\d+)[.,]0+$/D',$text,$m)) {
            $text=$m[1];
        }
        if (!preg_match('/^\d+$/D',$text)) {
            $numeric=preg_match('/^[+\-\d.,eE\h]+$/uD',$text);
            $detail=$numeric ? 'Empfangen: '.substr($text,0,40).'.' : 'Unerwartetes Textformat.';
            watchError($numeric?'decimal_or_exponent':'unexpected_text',"$detail Keine eindeutige ganze kcal-Summe. Nichts gespeichert.");
        }
        if (strlen($text)>5 || (int)$text>50000) {
            $detail=substr($text,0,36);
            watchError('oversized_integer',"Empfangen: $detail. Zahl zu groß. Bitte V4 aus der App laden.");
        }
        $raw=(int)$text;
    }
    if (is_string($raw)) {
        $raw=trim($raw);
        if (preg_match('/\s*(kcal|cal|kilocalories|kilokalorien|kj|kilojoules?)$/iu',$raw,$end)) {
            if ($units[strtolower($end[1])]!==$units[$unit]) watchError('unit_conflict','Die Einheiten stimmen nicht überein. Bitte kcal wählen.');
            $raw=trim(substr($raw,0,-strlen($end[0])));
        }
        // Keep separate lines and multiple values distinct. Never join them as digits.
        if (preg_match('/^\d{1,3}(?:[ \x{00a0}\x{202f}]\d{3})+(?:[.,]\d+)?$/uD',$raw)) {
            $raw=preg_replace('/[ \x{00a0}\x{202f}]/u','',$raw);
        }
        if (preg_match('/^\d{1,3}(?:\.\d{3})+,\d+$/D',$raw)) $raw=str_replace('.','',$raw);
        if (preg_match('/^\d{1,3}(?:,\d{3})+\.\d+$/D',$raw)) $raw=str_replace(',','',$raw);
        $raw=str_replace(',','.',$raw);
    }
    if (!is_numeric($raw)) watchError(is_array($raw)?'list':'format','Die Summe ist keine einzelne Zahl. Im Kurzbefehl das Feld active prüfen.');
    $energy=(float)$raw/$units[$unit];
    if ($shortcut && $energy==0) watchError('zero','Die Summe ist 0. Den Health-Typ auf dem iPhone neu auswählen und den Lesezugriff prüfen.');
    if (!is_finite($energy) || $energy<0 || $energy>50000) {
        // Echo the numeric input only to the caller. Never log the submitted value.
        $display=substr((string)$received,0,42);
        $reason=$energy<0?'negative':'too_large';
        watchError($reason,"Empfangen: $display ($unit). Außerhalb des gültigen Bereichs. Nichts gespeichert. Bitte mit dem roten Ring vergleichen.");
    }
    return $energy;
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
    validateEntries($data['logs']??null,['kg','steps','min','active','km','rest','pulse','sleep']);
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
        if (!$shared || !isset($_GET['profile'])) watchError('profile','Profil fehlt. Bitte den Kurzbefehl aus der App laden.');
        if (!validDay($day)) watchError('day','Das Datum fehlt oder ist ungültig. Im Kurzbefehl das Feld day prüfen.');
        $message=null;
        if ($_GET['watch']==='5') {
            require_once __DIR__.'/health.php';
            if (!$shortcut) watchError('v5_day','Bitte den heutigen Tag übertragen.');
            $updates=healthValues($in,$now);
            if (!$updates) watchError('v5_empty','Keine gültigen Werte. Bitte Health-Freigaben prüfen. Nichts gespeichert.');
            $labels=['active'=>'Aktivität','steps'=>'Schritte','min'=>'Training','km'=>'Strecke','rest'=>'Ruheenergie','pulse'=>'Ruhepuls','sleep'=>'Schlaf'];
            $missing=array_diff_key($labels,$updates);
            $message=count($updates).'/7 gespeichert.'.($missing?' Ohne Update für '.implode(', ',$missing).'.':'');
        } else {
            $updates=['active'=>round(watchEnergy($in,$shortcut))];
        }
        $logs=$value['logs'];
        $index=array_search($day,array_column($logs,'day'),true);
        if ($index===false) $index=count($logs);
        $stamp=$now->format(DATE_ATOM);
        $previous=$logs[$index]??[];
        $times=is_array($previous['healthTimes']??null)?$previous['healthTimes']:[];
        foreach ($updates as $field=>$number) $times[$field]=$stamp;
        $logs[$index]=array_merge($previous,$updates,['day'=>$day,'synced'=>$stamp,'healthTimes'=>$times]);
        if (isset($updates['active'])) $logs[$index]['watch']=true;
        $reply=['saved'=>true,'day'=>$day,'profile'=>$user,'message'=>$message];
        if ($logs===$value['logs']) respond($reply);
        $value['logs']=$logs;
        $db->prepare('UPDATE profiles SET body=?, version=version+1 WHERE name=?')->execute([json_encode($value),$user]);
        $db->exec('COMMIT');
        respond($reply);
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
