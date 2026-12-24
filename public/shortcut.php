<?php
$profile=$_GET['profile']??'';
if (getenv('FIT_MODE')!=='family'||!in_array($profile,['Andy','Josi'],true)) {
    http_response_code(404);
    exit;
}
$file=dirname(__DIR__)."/data/$profile-v4.shortcut";
if (!is_readable($file)) {
    http_response_code(404);
    exit('Der Kurzbefehl ist noch nicht verfügbar.');
}
header('Cache-Control: private, no-store');
header('Content-Type: application/x-apple-shortcut');
header('Content-Disposition: attachment; filename="Gemeinsam fit - '.$profile.' V4.shortcut"');
header('Content-Length: '.filesize($file));
readfile($file);
