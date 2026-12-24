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

    add('comment', '', WFCommentActionText=(
        f'Gemeinsam fit · {profile} · V4\nNur im Heim-WLAN verwenden. Sendet die Summe der heutigen aktiven '
        'Energie aus Apple Health an gesundheit.wagner.home (HTTP). Bei mehreren Quellen mit dem roten Ring vergleichen.'))
    filters = [
        dict(Bounded=True, Operator=4, Property='Type', Removable=False,
             Values=dict(Enumeration=state('WFStringSubstitutableState', 'Active Calories'))),
        dict(Bounded=True, Operator=1002, Property='Start Date', Removable=False,
             Values=dict(Number='7', Unit=16))
    ]
    samples = add('filter.health.quantity', 'Health Samples',
                  WFContentItemFilter=state('WFContentPredicateTableTemplate', dict(
                      WFActionParameterFilterPrefix=1, WFContentPredicateBoundedDate=False,
                      WFActionParameterFilterTemplates=filters)), WFContentItemLimitEnabled=False,
                  WFHKSampleFilteringUnit='kcal', WFHKSampleFilteringGroupBy='Day',
                  WFHKSampleFilteringFillMissing=False)
    # Let the Health query aggregate. Never run localized sample strings through
    # Shortcuts' numerical Statistics action. Send only one grouped value.
    count = add('count', 'Count', WFCountType='Items', Input=attachment(samples))
    first = add('getitemfromlist', 'Item from List', WFItemSpecifier='First Item',
                WFInput=attachment(samples))
    daily = add('properties.health.quantity', 'Value', WFContentItemPropertyName='Value',
                WFInput=attachment(first))
    # Literal text around the token prevents automatic numeric coercion in the JSON field.
    text = state('WFTextTokenString', {
        'string': 'kcal=\ufffc', 'attachmentsByRange': {'{5, 1}': daily}
    })
    endpoint = 'http://gesundheit.wagner.home/api.php?watch=4&profile=' + profile
    response = add('downloadurl', 'Contents of URL', WFURL=token(endpoint), WFHTTPMethod='POST',
                   WFHTTPHeaders=dictionary(**{'X-Fit':'1'}), WFHTTPBodyType='JSON',
                   WFJSONValues=dictionary(active=text, groups=count, unit='kcal', day='today'))
    add('notification', '', WFNotificationActionTitle='Gemeinsam fit V4 · '+profile,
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
