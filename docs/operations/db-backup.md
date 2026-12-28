# 데이터베이스 백업

Supabase 무료 요금제에는 자동 백업이 없다. 그래서 GitHub Actions(`.github/workflows/db-backup.yml`)가 매일 03:30(KST) 운영 DB를 내려받아, 운영자만 가진 키로 암호화한 파일을 Actions 아티팩트로 7일 보관한다. 처리방침 제5조 제9호(GitHub, 미국)와 제3조 제1항(만든 날부터 7일 뒤 삭제)이 이 동작을 적고 있다. 백업 부분은 2026년 12월 29일 공고, 2027년 1월 5일 시행이며(처리방침 부칙), 워크플로는 그 전에는 아무것도 내려받지 않는다.

## 무엇이 들어가나

Supabase의 [백업과 복원 안내](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)대로 세 파일을 만든다.

- `roles.sql`: 역할
- `schema.sql`: 스키마(Supabase가 관리하는 auth·storage 스키마 정의는 빠진다)
- `data.sql`: 데이터. auth 사용자와 storage 메타데이터도 들어간다.

프로필 이미지 파일 자체는 들어가지 않는다. 이미지를 잃으면 회원이 다시 올려야 한다.

세 파일을 묶어 [age](https://age-encryption.org)로 암호화한다. 공개 키(`BACKUP_AGE_RECIPIENT`)만 GitHub에 두므로 GitHub도, 저장소를 볼 수 있는 사람도 풀 수 없다. 저장소가 공개라 아티팩트 목록과 로그는 누구나 볼 수 있으니, 암호화 전 파일을 올리거나 데이터를 로그에 찍지 않는다.

## 처음 한 번 설정

1. 운영자 컴퓨터에서 키를 만든다. `brew install age` 뒤 `age-keygen -o readiary-backup.key`. 출력된 `Public key: age1...`이 공개 키다.
2. `readiary-backup.key`(비밀 키)는 이 컴퓨터와 비밀번호 관리자 같은 곳 두 군데에 둔다. 잃으면 모든 백업을 풀 수 없다. 저장소나 GitHub에는 올리지 않는다.
3. GitHub 저장소 Settings → Secrets and variables → Actions에서
   - Variables에 `BACKUP_AGE_RECIPIENT` = 공개 키(`age1...`)
   - Secrets에 `SUPABASE_DB_URL` = Supabase 대시보드 Connect의 Session pooler 연결 문자열(비밀번호 포함). GitHub 실행기는 IPv4라 직접 연결 주소는 쓰지 못한다.
4. 2027년 1월 5일부터 Actions → DB Backup → Run workflow로 한 번 돌려 성공과 아티팩트를 확인한다.

설정이 비어 있으면 워크플로가 실패하고, GitHub가 저장소 소유자에게 실패 메일을 보낸다.

## 복구

1. Actions → DB Backup의 실행에서 원하는 날짜의 아티팩트를 받아 압축을 푼다.
2. `age -d -i readiary-backup.key readiary-db-YYYYMMDD-HHMM.tar.gz.age | tar -xzf -`
3. 먼저 새 프로젝트나 로컬 Supabase에 복원해 내용을 확인한다. 운영 DB에 바로 덮어쓰지 않는다.

   ```sh
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "$TARGET_DB_URL"
   ```

4. 복구 뒤에는 [계정 탈퇴 운영](account-deletion.md)대로 백업 이후의 삭제 기록(30일 보관)을 다시 반영한다. 백업이 만든 뒤 7일이 지나 지워지므로 30일 기록으로 충분하다.
5. 풀어 둔 `.sql` 파일은 확인이 끝나면 지운다.

## 점검

- 한 달에 한 번 최신 아티팩트를 받아 풀어 보고 `data.sql` 크기가 줄지 않았는지 본다.
- 처음 설정한 뒤 한 번은 위 복구 절차를 로컬에서 끝까지 해 본다.
- 보관 기간(7일)이나 저장 위치를 바꾸려면 처리방침 제3조 제1항과 제5조 제9호를 먼저 고치고 7일 전에 공고한다.
