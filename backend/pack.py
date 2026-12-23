"""Build an allowlisted source-only QA candidate with no secrets, data or state."""
from pathlib import Path
import hashlib
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
backend = """README.md env.example scope.example.json package.json package-lock.json
Bind-Connector.ps1 prepare-test.ps1 pack.py app.mjs approvals.mjs decision.mjs
connector.mjs contract.mjs identity.mjs sandbox.mjs server.mjs test.mjs
connector/apiDefinition.json connector/apiProperties.json connector/settings.template.json
connector/gateway.json connector/approval-action.template.json connector/commands.json""".split()
backend += ['standalone/' + f for f in """README.md 001.sql 002.sql browser.mjs cluster.ps1 db.mjs
integration.mjs manage.mjs postcheck.mjs run.ps1 service.mjs start.mjs
launch.ps1 launcher.mjs public/index.html public/app.js public/style.css""".split()]
modules = """runtime submit-transaction operation-key notification-worker
policy-service policy-contract dispatch access-contract""".split()
files = ['backend/' + n for n in backend] + ['scripts/qa-' + n + '.mjs' for n in modules] + ['LICENSE','Start-TravelDesk.cmd','Stop-TravelDesk.cmd','docs/LOCAL_LAUNCH.md','docs/DUAL_ARCHITECTURE.md','docs/TRAVEL_DESK_RECOVERY.md']
def build(target):
    digest = {}
    with zipfile.ZipFile(target, 'x', zipfile.ZIP_DEFLATED) as bundle:
        for name in files:
            data = (root / name).read_bytes()
            digest[name] = hashlib.sha256(data).hexdigest()
            bundle.writestr(name, data)
        bundle.writestr('SHA256SUMS.txt', ''.join(v+'  '+k+'\n' for k,v in digest.items()))
    with zipfile.ZipFile(target) as bundle:
        assert bundle.testzip() is None
        for name, expected in digest.items():
            assert hashlib.sha256(bundle.read(name)).hexdigest() == expected
    print(len(digest), 'source files verified')
if __name__ == '__main__':
    build(sys.argv[1])
