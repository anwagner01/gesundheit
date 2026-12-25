"""Check the iOS shortcut wiring against action-specific parameter names."""
import plistlib
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from shortcuts import build


class ShortcutTests(unittest.TestCase):
    def test_connections(self):
        for profile in ('Andy', 'Josi'):
            workflow = plistlib.loads(plistlib.dumps(build(profile),fmt=plistlib.FMT_BINARY))
            actions = {a['WFWorkflowActionIdentifier'].split('actions.')[1]:
                       a['WFWorkflowActionParameters'] for a in workflow['WFWorkflowActions']}
            queries = [a['WFWorkflowActionParameters'] for a in workflow['WFWorkflowActions']
                       if a['WFWorkflowActionIdentifier'].endswith('.filter.health.quantity')]
            self.assertEqual(len(queries),7)
            for i, query in enumerate(queries):
                filters=query['WFContentItemFilter']['Value']['WFActionParameterFilterTemplates']
                self.assertEqual(filters[1]['Operator'],1001 if i>=4 else 1002)
                self.assertEqual(filters[0]['Values']['Enumeration']['Value'],
                    ['Active Calories','Steps','Walking + Running Distance','Resting Calories',
                     'Resting Heart Rate','Exercise Minutes','Sleep'][i])
                if i not in (4,6):
                    self.assertEqual(query['WFHKSampleFilteringGroupBy'],'Day')
                    self.assertEqual(query['WFHKSampleFilteringFillMissing'], i==5)
            self.assertEqual(queries[4]['WFContentItemLimitNumber'],1)
            self.assertNotIn('statistics', actions)
            self.assertNotIn('round', actions)
            send = actions['downloadurl']
            self.assertEqual(send['WFURL']['Value']['string'],
                             'http://gesundheit.wagner.home/api.php?watch=5&profile='+profile)
            self.assertEqual(send['WFHTTPMethod'], 'POST')
            fields = {item['WFKey']['Value']['string']: item['WFValue']['Value']
                      for item in send['WFJSONValues']['Value']['WFDictionaryFieldValueItems']}
            self.assertEqual(set(fields),{'active','steps','min','km','rest','pulse','sleep','day'})
            by_id={a['WFWorkflowActionParameters']['UUID']:a for a in workflow['WFWorkflowActions']}
            for i,(key,unit) in enumerate(zip(['active','steps','km','rest','pulse','min'],
                                              ['kcal','count','km','kcal','count/min','min'])):
                self.assertEqual(fields[key]['string'],key+'='+unit+'=\ufffc'+('|\ufffc' if i>=4 else ''))
                value=by_id[fields[key]['attachmentsByRange']['{%d, 1}' % (len(key)+len(unit)+2)]['OutputUUID']]['WFWorkflowActionParameters']
                self.assertEqual(value['WFContentItemPropertyName'],'Value')
                item=by_id[value['WFInput']['Value']['OutputUUID']]['WFWorkflowActionParameters']
                self.assertEqual(item['WFInput']['Value']['OutputUUID'],queries[i]['UUID'])
            self.assertEqual(fields['sleep']['string'],'sleep=\ufffc')
            self.assertEqual(fields['day']['string'], 'today')
            message = actions['notification']['WFNotificationActionBody']['Value']
            self.assertEqual(message['attachmentsByRange']['{0, 1}']['OutputUUID'],send['UUID'])


if __name__ == '__main__':
    unittest.main()
