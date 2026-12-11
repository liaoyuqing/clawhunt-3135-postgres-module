# Evidence manifest

Every file under evidence/ with its size and sha256. The screenshot is 1600 px wide
(acceptance criterion 2 asks for at least 1400 px). Reproduce everything with
node scripts/verify.mjs --tf <terraform> --work <scratch> --evidence evidence

| File | Bytes | Dimensions | sha256 |
| --- | --- | --- | --- |
| evidence/checks/ac-states.log | 689 | - | c62d013e291f290ed2e9528379a1b76d74cde96060e56f61dc2da5a74697c164 |
| evidence/logs/00-terraform-version.log | 182 | - | 75a8198f9c8b2155835758dfde1392f50c0660bcb2b4e9e3b3331d070ea35d57 |
| evidence/logs/01-fmt.log | 39 | - | 406a5f798ec3d3dd88003e5976323f30648ac258b06f89aeb9c33f3ccdab1315 |
| evidence/logs/02-stage.log | 74 | - | e7b0e559dd37d682415831144d28560a00a51d24a647aad6d089ec3c6676685c |
| evidence/logs/03-dev-init.log | 1676 | - | 1e20b5b6170bab95ae223ac14963505209b8988a1037549260e76f7888ddc378 |
| evidence/logs/04-dev-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/05-dev-plan.log | 16118 | - | 6e4e2b05b371873751d4f544bf1735643e0d0d3a0e6c7c18e17d76695f45d062 |
| evidence/logs/06-prod-init.log | 1676 | - | dc923ca2f54b73e671552fe4b1b864f2558c5937f1ce5fc36538c6d445ec0773 |
| evidence/logs/07-prod-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/08-prod-plan.log | 16316 | - | a90ca2fbd3cf9b2908efe2820c014a1139260b0d451942253ee62d747a11af01 |
| evidence/logs/09-prod-validation-negative.log | 7887 | - | 24b7d8b3b271e40b4e43a3123db73a8fbba1e85eae3b2cf79f8af7672d2e6744 |
| evidence/logs/10-node-test.log | 1389 | - | 592e514d8faca0f99fb9ae0bc8ae37592bbc84c15455eee8d2a6fb6ba5148661 |
| evidence/logs/99-verify-console.log | 3274 | - | bafb37ba16040a691abecf8f487da43917a3d02a2765b1b1220f3c66b0e4ab44 |
| evidence/logs/psql-ac2.log | 2173 | - | d0c9aaa1085f8ae28ac3d4c05d0477087643184cc88762084092c458542ec97d |
| evidence/pg16-extensions.png | 67106 | 1600x2350 | af33549116179ef2796d52365c0f6e255d00285620cca601488aab2448a51fc8 |
| evidence/plan.json | 44278 | - | d251e906ccf642ecb44c064321e5492f14847cfd1fafc82030c9692b42d25968 |
| evidence/plan.txt | 15747 | - | 777af87177f5b4c9c46c26c05cb684e8d03ae3acaa0cdc134db41d3295cf189d |
| evidence/test-report.json | 6936 | - | 0d7ba86d0a20d718f52e5d2ba48eb0eaa52401bd2349a18dee46038f450ac795 |

Total: 18 files, 185650 bytes.

The psql session in evidence/logs/psql-ac2.log was captured on the volunteer PostgreSQL
16.16 + pgvector 0.8.7 host named in its header; evidence/pg16-extensions.png is a terminal
rendering of that real log. Neither is a capture of the customer bastion, which needs the
cloud account the delivery does not have.
