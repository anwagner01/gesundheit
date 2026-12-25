"""Generate unsigned Apple Shortcuts. Sign separately with macOS shortcuts sign."""
import plistlib
import sys
import uuid
from pathlib import Path


def state(kind, value):
    return {'WFSerializationType': kind, 'Value': value}


def attachment(value):
    return state('WFTextTokenAttachment', value)


def token(value):
    if isinstance(value, str):
        return state('WFTextTokenString', {'string': value})
    if value.get('WFSerializationType') == 'WFTextTokenString':
        return value
    return state('WFTextTokenString', {'string': '\ufffc', 'attachmentsByRange': {'{0, 1}': value}})


def dictionary(**fields):
    items = [dict(WFItemType=0, WFKey=token(key), WFValue=token(value))
             for key, value in fields.items()]
    return state('WFDictionaryFieldValue', {'WFDictionaryFieldValueItems': items})


def build(profile):
    actions = []

    def add(identifier, output, **params):
        key = str(uuid.uuid4()).upper()
        actions.append(dict(WFWorkflowActionIdentifier='is.workflow.actions.' + identifier,
                            WFWorkflowActionParameters=dict(UUID=key, **params)))
        return dict(Type='ActionOutput', OutputUUID=key, OutputName=output)

    def interpolate(prefix, *outputs):
        text = prefix
        refs = {}
        for ref in outputs:
            if refs:
                text += '|'
            refs['{%d, 1}' % len(text)] = ref
            text += '\ufffc'
        return state('WFTextTokenString', dict(string=text, attachmentsByRange=refs))

    add('comment', '', WFCommentActionText=(
        f'Gemeinsam fit · {profile} · V5\nNur im Heim-WLAN starten. Sendet Energie, Schritte, '
        'Trainingsminuten, Strecke, Ruhepuls und Schlafphasen mit Zeiten der letzten 2 Tage '
        'per HTTP an gesundheit.wagner.home. Nur die Schlafdauer wird gespeichert.'))
    fields = dict(day='today')
    endpoint = 'http://gesundheit.wagner.home/api.php?watch=5&profile=' + profile

    def send():
        return add('downloadurl', 'Contents of URL', WFURL=token(endpoint), WFHTTPMethod='POST',
                       WFHTTPHeaders=dictionary(**{'X-Fit':'1'}), WFHTTPBodyType='JSON',
                       WFJSONValues=dictionary(**fields))

    for key, label, unit in [
        ('active','Active Calories','kcal'), ('steps','Steps','count'),
        ('km','Walking + Running Distance','km'), ('rest','Resting Calories','kcal'),
        ('min','Exercise Minutes','min'), ('pulse','Resting Heart Rate','count/min'),
        ('sleep','Sleep',None)
    ]:
        filters = [
            dict(Bounded=True, Operator=4, Property='Type', Removable=False,
                 Values=dict(Enumeration=state('WFStringSubstitutableState',label))),
            dict(Bounded=True, Operator=1001 if key=='sleep' else 1002, Property='Start Date',
                 Removable=False, Values=dict(Number='2', Unit=16))
        ]
        options = dict(WFContentItemLimitEnabled=False)
        if unit:
            options.update(WFHKSampleFilteringUnit=unit)
        if key=='pulse':
            options.update(WFContentItemSortProperty='Start Date', WFContentItemSortOrder='Latest First',
                           WFContentItemLimitEnabled=True, WFContentItemLimitNumber=1)
        elif key!='sleep':
            options.update(WFHKSampleFilteringGroupBy='Day', WFHKSampleFilteringFillMissing=False)
        samples = add('filter.health.quantity', 'Health Samples',
                      WFContentItemFilter=state('WFContentPredicateTableTemplate', dict(
                          WFActionParameterFilterPrefix=1, WFContentPredicateBoundedDate=False,
                          WFActionParameterFilterTemplates=filters)), **options)
        # Empty queries run zero iterations. Keep the localized value as text throughout.
        group = str(uuid.uuid4()).upper()
        add('repeat.each','',GroupingIdentifier=group,WFControlFlowMode=0,WFInput=attachment(samples))
        item = attachment(dict(Type='Variable',VariableName='Repeat Item'))
        parts = [add('properties.health.quantity','Value',WFContentItemPropertyName='Value',WFInput=item)]
        if key=='sleep':
            for prop in ['Start Date','End Date']:
                stamp = add('properties.health.quantity',prop,WFContentItemPropertyName=prop,WFInput=item)
                parts.append(add('format.date','Formatted Date',WFDate=token(stamp),
                                 WFDateFormatStyle='Custom',WFDateFormat="yyyy-MM-dd'T'HH:mm:ssXXX"))
        add('gettext','Text',WFTextActionText=interpolate((unit or 'stage')+'=',*parts))
        results = add('repeat.each','Repeat Results',GroupingIdentifier=group,WFControlFlowMode=2)
        combined = add('text.combine','Combined Text',WFInput=attachment(results),WFTextSeparator='New Lines')
        fields[key] = interpolate(key+'=',combined)
        # Persist core measurements before optional queries that can stop iOS.
        if key in ('steps','rest','min','pulse','sleep'):
            response = send()
    add('notification', '', WFNotificationActionTitle='Gemeinsam fit V5 · '+profile,
        WFNotificationActionBody=token(response), WFNotificationActionSound=False)
    return dict(WFWorkflowActions=actions, WFWorkflowClientVersion='3036.0.4',
                WFWorkflowMinimumClientVersion=900, WFWorkflowMinimumClientVersionString='900',
                WFWorkflowIcon=dict(WFWorkflowIconStartColor=429133823 if profile=='Andy' else 2071128575,
                                    WFWorkflowIconGlyphNumber=61440),
                WFWorkflowTypes=[], WFWorkflowInputContentItemClasses=[], WFWorkflowImportQuestions=[],
                WFWorkflowHasShortcutInputVariables=False)


if __name__ == '__main__':
    dest = Path(sys.argv[1])
    dest.mkdir(parents=True, exist_ok=True)
    for name in ['Andy','Josi']:
        (dest / f'Gemeinsam fit - {name}.shortcut').write_bytes(plistlib.dumps(build(name),fmt=plistlib.FMT_BINARY))
