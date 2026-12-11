# Evidence manifest

Every file under evidence/ with its size and sha256, produced by `node scripts/manifest.mjs`.
Reproduce the evidence itself with
`node scripts/verify.mjs --tf <terraform> --work <scratch> --evidence evidence`.

| File | Bytes | Dimensions | sha256 |
| --- | --- | --- | --- |
| evidence/checks/ac-states.log | 736 | - | a73cd85b897124d92a1e54f439de28447b7e7a8285de46c4acfd19ea098e83d0 |
| evidence/logs/00-terraform-version.log | 182 | - | 75a8198f9c8b2155835758dfde1392f50c0660bcb2b4e9e3b3331d070ea35d57 |
| evidence/logs/01-fmt.log | 39 | - | 406a5f798ec3d3dd88003e5976323f30648ac258b06f89aeb9c33f3ccdab1315 |
| evidence/logs/02-stage.log | 96 | - | 2429d27317d8c739753859bbfd065900206e9ffde3dfefeb9ffc762194e37ac2 |
| evidence/logs/03-dev-init.log | 1676 | - | dc923ca2f54b73e671552fe4b1b864f2558c5937f1ce5fc36538c6d445ec0773 |
| evidence/logs/04-dev-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/05-dev-plan.log | 16118 | - | 6e4e2b05b371873751d4f544bf1735643e0d0d3a0e6c7c18e17d76695f45d062 |
| evidence/logs/06-prod-init.log | 1676 | - | dc923ca2f54b73e671552fe4b1b864f2558c5937f1ce5fc36538c6d445ec0773 |
| evidence/logs/07-prod-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/08-prod-plan.log | 16316 | - | a90ca2fbd3cf9b2908efe2820c014a1139260b0d451942253ee62d747a11af01 |
| evidence/logs/09-prod-validation-negative.log | 7887 | - | 24b7d8b3b271e40b4e43a3123db73a8fbba1e85eae3b2cf79f8af7672d2e6744 |
| evidence/logs/10-node-test.log | 1540 | - | 2e30bc9aa7a912909a369ed8de91ea6ab5f8835963113e1da8f23b761fd528c7 |
| evidence/logs/99-verify-console.log | 3877 | - | 96fcc0cba0b6e4ef9de8c00158a4d8233e08f61558a228937c329ae9b34f7e11 |
| evidence/logs/ac2-live-rerun.log | 1745 | - | 0d7f1dd7be122fd1ab6096658ab4465f36e6d6c5834b0b42e8e8410710972739 |
| evidence/logs/psql-ac2.log | 2401 | - | 6e17594cceaea9b7d79d37b2c619565dc5abdc694f1af53a108c730724f7ea06 |
| evidence/pg16-extensions.png | 118448 | 1400x2545 | 328346aaf61736f1a857aed169f24ae7d711984e08e10acef418a7bcafb4419a |
| evidence/plan.json | 44278 | - | 379007891af16a12855743f7b19b1aabd7ffaa03a23d30a47e47fec0ef4552f0 |
| evidence/plan.txt | 15747 | - | 777af87177f5b4c9c46c26c05cb684e8d03ae3acaa0cdc134db41d3295cf189d |
| evidence/test-report.json | 7900 | - | d4e1ba125eaeafe91a1f8d2ce0bce2d855e875ed9de1d35d87b68737dd911da3 |

Total: 19 files, 240752 bytes.

The psql session in evidence/logs/psql-ac2.log was captured on the volunteer PostgreSQL
16.16 + pgvector 0.8.7 host named in its header (address redacted); evidence/pg16-extensions.png
is a rendering of that real log, and evidence/logs/ac2-live-rerun.log repeats the same
statements later with a different client. None of the three is a capture of the customer
bastion, which needs the cloud account the delivery does not have.
