"""Package a caller-bound QA submission cohort from the verified 1.0.0.12 export."""
import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from uuid import UUID
from zipfile import ZipFile, ZIP_DEFLATED


def build(source, manifest, output):
    scope = json.loads(Path(manifest).read_text(encoding='utf-8-sig'))
    ids = scope['ids']
    if set(ids) != {'ZERO', 'MAP', 'CAP', 'END', 'RACE', 'CLAIM'} or len(set(ids.values())) != 6:
        raise ValueError('Expected six isolated draft IDs')
    with ZipFile(source) as z:
        files = {n: z.read(n) for n in z.namelist()}
    name, = [n for n in files if n.startswith('Workflows/')]
    xml = files['solution.xml']
    if not name.startswith('Workflows/TD-QA-PolicyValidation-') or b'<UniqueName>TravelDeskQAPolicyRuntime</UniqueName>' not in xml or b'<Version>1.0.0.12</Version>' not in xml:
        raise ValueError('Unexpected QA scaffold')
    obj = json.loads(files[name].decode('utf-8-sig'))
    properties = obj['properties']
    connection, = properties['connectionReferences'].values()
    if connection['impersonation']['source'] != 'invoker':
        raise ValueError('Missing caller binding')
    definition = properties['definition']
    original = definition['actions']['Validate']['actions']
    guard, sep, _ = original['Boundary_authorized']['expression'].partition(',or(equals(triggerBody()')
    if not sep or not guard.startswith('@and(equals(') or 'x-ms-user-email' not in guard:
        raise ValueError('Missing QA caller')
    for rid in ids.values():
        if str(UUID(rid)) != rid or UUID(rid).version != 4 or rid in str(obj):
            raise ValueError('Only fresh QA IDs')
    seed = ids['ZERO']
    read = copy.deepcopy(original['Exact_request']['actions']['Read_request'])
    read['inputs']['parameters']['recordId'] = seed
    scaffold = copy.deepcopy(obj)
    scaffold['properties']['definition']['actions'] = {'Get_a_row_by_ID': read}
    with tempfile.TemporaryDirectory(dir=Path(output).parent) as work:
        start, end = Path(work)/'input.json', Path(work)/'candidate.json'
        start.write_text(json.dumps(scaffold), encoding='utf8')
        subprocess.run(['node', Path(__file__).with_name('complete-policy-qa.mjs'), start, end, seed, 'submit', '0'], check=True)
        actions = json.loads(end.read_text(encoding='utf8'))['properties']['definition']['actions']
    exact = actions['Validate']['actions']['Exact_request']
    submit = actions['Submit_if_requested']
    allowed = lambda suffix: 'or('+','.join("equals(triggerBody()?['text'],'"+i+suffix+"')" for i in ids.values())+')'
    submitting = allowed('|submit')
    exact['expression'] = guard+',or('+allowed('')+','+submitting+'))'
    submit['expression'] = '@and('+submitting+",equals(actions('Validate')?['status'],'Succeeded'),equals(variables('decision')?['passed'],true))"
    body = actions['Respond']['inputs']['body']
    needle = "equals(triggerBody()?['text'],'"+seed+"|submit')"
    if body['result'].count(needle) != 1:
        raise ValueError('Unknown response')
    body['result'] = body['result'].replace(needle, submitting)
    rid = "first(split(triggerBody()?['text'],'|'))"

    def rebind(value):
        if isinstance(value, dict):
            return {k: rebind(v) for k, v in value.items()}
        if isinstance(value, list):
            return [rebind(v) for v in value]
        if isinstance(value, str) and seed in value:
            if value.startswith('@'):
                raise ValueError('Unexpected embedded expression')
            return '@'+rid if value == seed else value.replace(seed, '@{'+rid+'}')
        return value

    exact['actions'] = rebind(exact['actions'])
    submit['actions'] = rebind(submit['actions'])
    # Only the isolated race draft pauses between the budget reads.
    steps = submit['actions']
    steps['Budget_race_window'] = {
        'type': 'If', 'expression': "@equals("+rid+",'"+ids['RACE']+"')",
        'actions': {'Wait_for_budget_write': {'type': 'Wait', 'inputs': {'interval': {'count': 30, 'unit': 'Second'}}}},
        'else': {'actions': {}}, 'runAfter': {'Read_before_submit': ['Succeeded']}}
    steps['Read_budget_before_submit']['runAfter'] = {'Budget_race_window': ['Succeeded']}
    for branch in ['Expense_total_authorized', 'Boundary_authorized']:
        actions['Validate']['actions'][branch] = original[branch]
    definition['actions'] = actions
    files[name] = json.dumps(obj, ensure_ascii=False).encode()
    files['solution.xml'] = xml.replace(b'<Version>1.0.0.12</Version>', b'<Version>1.0.0.14</Version>')
    with ZipFile(output, 'x', ZIP_DEFLATED) as z:
        for n, v in files.items():
            z.writestr(n, v)


if __name__ == '__main__':
    build(*sys.argv[1:])
