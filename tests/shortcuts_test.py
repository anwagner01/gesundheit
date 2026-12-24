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
            samples = actions['filter.health.quantity']
            self.assertEqual(samples['WFHKSampleFilteringUnit'], 'kcal')
            self.assertEqual(samples['WFHKSampleFilteringGroupBy'], 'Day')
            self.assertFalse(samples['WFHKSampleFilteringFillMissing'])
            predicates = samples['WFContentItemFilter']['Value']['WFActionParameterFilterTemplates']
            self.assertEqual(predicates[0]['Values']['Enumeration']['Value'], 'Active Calories')
            self.assertEqual((predicates[1]['Property'], predicates[1]['Operator']), ('Start Date', 1002))
            self.assertNotIn('statistics', actions)
            self.assertNotIn('round', actions)
            count = actions['count']
            self.assertEqual(count['Input']['Value']['OutputUUID'], samples['UUID'])
            first = actions['getitemfromlist']
            self.assertEqual(first['WFInput']['Value']['OutputUUID'], samples['UUID'])
            details = actions['properties.health.quantity']
            self.assertEqual(details['WFInput']['Value']['OutputUUID'], first['UUID'])
            self.assertEqual(details['WFContentItemPropertyName'], 'Value')
            send = actions['downloadurl']
            self.assertEqual(send['WFURL']['Value']['string'],
                             'http://gesundheit.wagner.home/api.php?watch=4&profile='+profile)
            self.assertEqual(send['WFHTTPMethod'], 'POST')
            fields = {item['WFKey']['Value']['string']: item['WFValue']['Value']
                      for item in send['WFJSONValues']['Value']['WFDictionaryFieldValueItems']}
            self.assertEqual(fields['active']['string'], 'kcal=\ufffc')
            self.assertEqual(fields['active']['attachmentsByRange']['{5, 1}']['OutputUUID'],details['UUID'])
            self.assertEqual(fields['groups']['attachmentsByRange']['{0, 1}']['OutputUUID'],count['UUID'])
            self.assertEqual(fields['unit']['string'], 'kcal')
            self.assertEqual(fields['day']['string'], 'today')
            message = actions['notification']['WFNotificationActionBody']['Value']
            self.assertEqual(message['attachmentsByRange']['{0, 1}']['OutputUUID'],send['UUID'])


if __name__ == '__main__':
    unittest.main()
