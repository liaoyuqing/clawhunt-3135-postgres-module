# Evidence manifest

Every file under evidence/ with its size and sha256. The screenshot is 1600 px wide
(acceptance criterion 2 asks for at least 1400 px). Reproduce everything with
node scripts/verify.mjs --tf <terraform> --work <scratch> --evidence evidence

| File | Bytes | Dimensions | sha256 |
| --- | --- | --- | --- |
| evidence/checks/ac-states.log | 701 | - | dfe52dffd2905fbae3415d2ed64472e06be3cef36843edee51fe72d73a1a86b1 |
| evidence/logs/00-terraform-version.log | 182 | - | 75a8198f9c8b2155835758dfde1392f50c0660bcb2b4e9e3b3331d070ea35d57 |
| evidence/logs/01-fmt.log | 39 | - | 406a5f798ec3d3dd88003e5976323f30648ac258b06f89aeb9c33f3ccdab1315 |
| evidence/logs/02-stage.log | 74 | - | e7b0e559dd37d682415831144d28560a00a51d24a647aad6d089ec3c6676685c |
| evidence/logs/03-dev-init.log | 1676 | - | dc923ca2f54b73e671552fe4b1b864f2558c5937f1ce5fc36538c6d445ec0773 |
| evidence/logs/04-dev-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/05-dev-plan.log | 16118 | - | 6e4e2b05b371873751d4f544bf1735643e0d0d3a0e6c7c18e17d76695f45d062 |
| evidence/logs/06-prod-init.log | 1676 | - | 7f8ec10bc200cd3f644c0e971befa8ebc531990bfb091defd48458742ccb9336 |
| evidence/logs/07-prod-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/08-prod-plan.log | 16316 | - | a90ca2fbd3cf9b2908efe2820c014a1139260b0d451942253ee62d747a11af01 |
| evidence/logs/09-prod-validation-negative.log | 7887 | - | 24b7d8b3b271e40b4e43a3123db73a8fbba1e85eae3b2cf79f8af7672d2e6744 |
| evidence/logs/10-node-test.log | 1391 | - | abf39c38bf30615838d1f2f66d2e4a74579a5941098c3f82cad5c5ea8d290d62 |
| evidence/logs/99-verify-console.log | 3877 | - | 2f6616041912a442063e6c97c2f2ff91e2b8ded33c79926ec3dc453dd7904459 |
| evidence/logs/psql-ac2.log | 2173 | - | d0c9aaa1085f8ae28ac3d4c05d0477087643184cc88762084092c458542ec97d |
| evidence/pg16-extensions.png | 67106 | 1600x2350 | af33549116179ef2796d52365c0f6e255d00285620cca601488aab2448a51fc8 |
| evidence/plan.json | 44278 | - | f100cc33b0a90e76ad5222bf8de33c1fb3a8adf8825ca80d5d62070f8f635105 |
| evidence/plan.txt | 15747 | - | 777af87177f5b4c9c46c26c05cb684e8d03ae3acaa0cdc134db41d3295cf189d |
| evidence/test-report.json | 7875 | - | 99df9cca169f16c3bfceb8443318b6e9371f7d5e726176079eaace98f8e30252 |

Total: 18 files, 187206 bytes.

The psql session in evidence/logs/psql-ac2.log was captured on the volunteer PostgreSQL
16.16 + pgvector 0.8.7 host named in its header; evidence/pg16-extensions.png is a terminal
rendering of that real log. Neither is a capture of the customer bastion, which needs the
cloud account the delivery does not have.
