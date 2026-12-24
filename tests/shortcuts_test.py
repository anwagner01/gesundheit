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
            details = actions['properties.health.quantity']
            self.assertEqual(details['WFInput']['Value']['OutputUUID'], samples['UUID'])
            stats = actions['statistics']
            self.assertEqual(stats['Input']['Value']['OutputUUID'], details['UUID'])
            rounded = actions['round']
            self.assertEqual(rounded['WFInput']['Value']['OutputUUID'],stats['UUID'])
            self.assertEqual(rounded['WFRoundDecimalPlaces'],0)
            send = actions['downloadurl']
            self.assertEqual(send['WFURL']['Value']['string'],
                             'http://gesundheit.wagner.home/api.php?watch=3&profile='+profile)
            self.assertEqual(send['WFHTTPMethod'], 'POST')
            fields = {item['WFKey']['Value']['string']: item['WFValue']['Value']
                      for item in send['WFJSONValues']['Value']['WFDictionaryFieldValueItems']}
            self.assertEqual(fields['active']['attachmentsByRange']['{0, 1}']['OutputUUID'],rounded['UUID'])
            self.assertEqual(fields['unit']['string'], 'kcal')
            self.assertEqual(fields['day']['string'], 'today')
            message = actions['notification']['WFNotificationActionBody']['Value']
            self.assertEqual(message['attachmentsByRange']['{0, 1}']['OutputUUID'],send['UUID'])


if __name__ == '__main__':
    unittest.main()
