<?php
declare(strict_types=1);

// Sleep is assigned to the day the night ends. Merge intervals across sources.
function sleepMinutes(string $text, DateTimeImmutable $now): ?int {
    $end=$now->setTime(18,0);
    $start=$end->modify('-1 day')->getTimestamp();
    $limit=min($end->getTimestamp(),$now->getTimestamp());
    $intervals=[];
    foreach (explode("\n",$text) as $line) {
        $parts=explode('|',trim($line));
        if (count($parts)!==3 || !preg_match('/^stage=(?:asleep(?: \((?:unspecified|core|deep|rem)\)| (?:core|deep|rem))?|schlafend(?: \(unspezifisch\))?|schlaf|kernschlaf|tiefschlaf|rem(?:[ -]?schlaf)?|core|deep)$/iuD',$parts[0])) continue;
        foreach ([1,2] as $i) {
            $d=DateTimeImmutable::createFromFormat(DATE_ATOM,$parts[$i]);
            if (!$d || $d->format(DATE_ATOM)!==$parts[$i]) continue 2;
            $times[$i]=$d->getTimestamp();
        }
        $a=max($start,$times[1]);
        $b=min($limit,$times[2]);
        if ($a<$b && $times[2]-$times[1]<=86400) $intervals[]=[$a,$b];
    }
    sort($intervals);
    $seconds=0;
    $cursor=$start;
    foreach ($intervals as [$a,$b]) {
        $seconds+=max(0,$b-max($cursor,$a));
        $cursor=max($cursor,$b);
    }
    return (int)round($seconds/60) ?: null;
}

function healthValues(array $in,DateTimeImmutable $now): array {
    $rules=[
        'active'=>['kcal','kcal|kilokalorien|kilocalories',1,50000],
        'steps'=>['count','count|steps|schritte',1,200000],
        'min'=>['min','min|minutes|minuten',1,1440],
        'km'=>['km','km|kilometer|kilometers',0.005,500],
        'rest'=>['kcal','kcal|kilokalorien|kilocalories',1,15000],
        'pulse'=>['count/min','bpm|count\/min|schläge\/min|s\/min',20,250]
    ];
    $result=[];
    foreach ($rules as $key=>[$unit,$suffix,$low,$high]) {
        $raw=$in[$key]??null;
        $prefix="$key=$unit=";
        if (!is_string($raw) || !str_starts_with($raw,$prefix)) continue;
        // V5.1 tags the latest exercise and pulse sample with its local day.
        if (($key==='min' || $key==='pulse') && str_contains($raw,'|')) {
            [$raw,$date]=explode('|',$raw,2);
            if ($date!==$now->format('Y-m-d')) continue;
        }
        $amount=preg_replace("/\\h*(?:$suffix)\\h*$/iuD",'',trim(substr($raw,strlen($prefix))));
        if ($key==='steps' && preg_match('/^[1-9]\d{0,2}[.,\h]\d{3}$/uD',$amount)) {
            $amount=preg_replace('/[.,\h]/u','',$amount);
        } elseif (preg_match('/^([1-9]\d{0,2})([.,\h])(\d{3})([.,]\d+)?$/uD',$amount,$m)) {
            if (isset($m[4]) && $m[2]!==$m[4][0] || !in_array($m[2],['.',','],true))
                $amount=$m[1].$m[3].($m[4]??'');
            elseif ($key!=='km' && strlen($m[1])<3) continue;
        }
        if (!preg_match('/^\d+(?:[.,]\d+)?$/D',$amount)) continue;
        $n=(float)str_replace(',','.',$amount);
        if ($n<$low || $n>$high || ($key==='steps' && floor($n)!==$n)) continue;
        $result[$key]=round($n,$key==='km'?2:0);
    }
    $sleep=$in['sleep']??null;
    if (is_string($sleep) && str_starts_with($sleep,'sleep=') && strlen($sleep)<=131072) {
        $duration=sleepMinutes(substr($sleep,6),$now);
        if ($duration) $result['sleep']=$duration;
    }
    return $result;
}
