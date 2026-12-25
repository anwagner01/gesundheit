<?php
$profile=$_GET['profile']??'';
if (getenv('FIT_MODE')!=='family'||!in_array($profile,['Andy','Josi'],true)) {
    http_response_code(404);
    exit;
}
$v=($_GET["v"]??"5")==="4"?4:'5.1';
$file=dirname(__DIR__)."/data/$profile-v$v.shortcut";
if (!is_readable($file)) {
    http_response_code(404);
    exit('Der Kurzbefehl ist noch nicht verfügbar.');
}
header('Cache-Control: private, no-store');
header('Content-Type: application/x-apple-shortcut');
header('Content-Disposition: attachment; filename="Gemeinsam fit - '.$profile.' V'.$v.'.shortcut"');
header('Content-Length: '.filesize($file));
readfile($file);
