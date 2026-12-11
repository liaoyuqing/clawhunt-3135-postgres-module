# Evidence manifest

Every file under evidence/ with its size and sha256, produced by `node scripts/manifest.mjs`.
Reproduce the evidence itself with
`node scripts/verify.mjs --tf <terraform> --work <scratch> --evidence evidence`.

| File | Bytes | Dimensions | sha256 |
| --- | --- | --- | --- |
| evidence/checks/ac-states.log | 767 | - | d810fc5157360955b873bee4fa0e8b6ad854b2123bbeeabbeaa0f4d1ac288070 |
| evidence/logs/00-terraform-version.log | 182 | - | 75a8198f9c8b2155835758dfde1392f50c0660bcb2b4e9e3b3331d070ea35d57 |
| evidence/logs/01-fmt.log | 39 | - | 406a5f798ec3d3dd88003e5976323f30648ac258b06f89aeb9c33f3ccdab1315 |
| evidence/logs/02-stage.log | 96 | - | ffe6039b91baa69903196395e5a6021f6eca3334001670838352caad93800943 |
| evidence/logs/03-dev-init.log | 1676 | - | 7f8ec10bc200cd3f644c0e971befa8ebc531990bfb091defd48458742ccb9336 |
| evidence/logs/04-dev-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/05-dev-plan.log | 16118 | - | 6e4e2b05b371873751d4f544bf1735643e0d0d3a0e6c7c18e17d76695f45d062 |
| evidence/logs/06-prod-init.log | 1676 | - | 7f8ec10bc200cd3f644c0e971befa8ebc531990bfb091defd48458742ccb9336 |
| evidence/logs/07-prod-validate.log | 45 | - | 73dd07286cc5673f9dc8855ab41630865341f23edde98f34d78b96064f2d4cd6 |
| evidence/logs/08-prod-plan.log | 16316 | - | a90ca2fbd3cf9b2908efe2820c014a1139260b0d451942253ee62d747a11af01 |
| evidence/logs/09-prod-validation-negative.log | 7887 | - | 24b7d8b3b271e40b4e43a3123db73a8fbba1e85eae3b2cf79f8af7672d2e6744 |
| evidence/logs/10-node-test.log | 1541 | - | 8f9a919bccb30236a36e2ced81708281152e6374915bf83ba14660eae7fc4f86 |
| evidence/logs/11-docker-build.log | 2123 | - | 4f87ba504369436aad7358b4abfca3c98023e91b55f0ff705c90d7bb2c163642 |
| evidence/logs/12-docker-run.log | 9599 | - | b963ef2862b453d8d9568d431a84fb3e1d02330edf1fc3a079fa057fa11c0fd1 |
| evidence/logs/99-verify-console.log | 3877 | - | 96fcc0cba0b6e4ef9de8c00158a4d8233e08f61558a228937c329ae9b34f7e11 |
| evidence/logs/ac2-docker.log | 2623 | - | b439402f05868822b56ed876a8994c4dd047ae44574ec4da36360aacd5f409e2 |
| evidence/logs/ac2-live-rerun.log | 1745 | - | 0d7f1dd7be122fd1ab6096658ab4465f36e6d6c5834b0b42e8e8410710972739 |
| evidence/logs/psql-ac2.log | 2401 | - | 6e17594cceaea9b7d79d37b2c619565dc5abdc694f1af53a108c730724f7ea06 |
| evidence/pg16-extensions.png | 123988 | 1458x2518 | 34481990275b8f78ff9a5fbcc94bf5ebe787b05c9e6856492c6f6cf51029b14b |
| evidence/plan.json | 44278 | - | 4ca1895e3d8886e77d0166283b2fb37a1add654c37e4aa95d6e7ddb752a854c1 |
| evidence/plan.txt | 15747 | - | 777af87177f5b4c9c46c26c05cb684e8d03ae3acaa0cdc134db41d3295cf189d |
| evidence/test-report.json | 7900 | - | b9162173691ba3b3c18c67ed5339917f38882c6070728427c4f623222d0db831 |

Total: 22 files, 260669 bytes.

AC2 evidence comes in layers. evidence/logs/ac2-docker.log is a containerised PostgreSQL 16.16
+ pgvector run of exactly the SQL the collector sends; evidence/pg16-extensions.png is a
terminal-style rendering of that container transcript. evidence/logs/psql-ac2.log was captured
earlier on the volunteer PostgreSQL 16.16 + pgvector 0.8.7 host named in its header (address
redacted), and evidence/logs/ac2-live-rerun.log repeats the same statements with a different
client. None of them is a capture of the customer bastion, which needs the cloud account this
delivery does not have.
