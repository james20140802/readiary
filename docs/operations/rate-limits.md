# 계정별 요청 횟수 제한

한 계정이 짧은 시간에 너무 많은 요청을 보내 서버의 외부 키(카카오 책 검색)를 다 쓰거나, 좋아요·댓글·토론으로 다른 독자에게 알림을 쏟아 내지 못하게 막는다. 평소 쓰는 사람은 닿지 않는 높이로 둔다.

마이그레이션: `supabase/migrations/20261228090000_account_rate_limits.sql`

## 한도

창은 두 가지다. **10분**은 시각을 600초 단위로 나눈 고정 창이고, **하루**는 한국 날짜(자정에 초기화)다. 둘 중 하나라도 차면 거절한다.

| 행동                                    | 이름(`action`)  | 10분 | 하루  | 세는 곳                                                 |
| --------------------------------------- | --------------- | ---- | ----- | ------------------------------------------------------- |
| 책 검색(카카오 키 대리 호출)            | `book_search`   | 60   | 300   | `/api/books/search`가 카카오에 묻기 전 `take_rate_limit` |
| 친구 찾기                               | `friend_search` | 20   | 100   | `/api/friends/search`가 프로필을 찾기 전 `take_rate_limit` |
| 좋아요(기록·달의 발췌집 합산, 누를 때만) | `like`          | 100  | 1,000 | `likes`, `monthly_excerpt_likes` BEFORE INSERT 트리거    |
| 댓글·답글(기록·달의 발췌집 합산)         | `comment`       | 30   | 300   | `comments`, `monthly_excerpt_comments` 트리거            |
| 문장 토론 발제                          | `debate`        | 5    | 20    | `debates` 트리거                                         |
| 토론 답                                 | `debate_answer` | 20   | 100   | `debate_answers` 트리거(`parent_id` 없음)                |
| 토론 답글                               | `debate_reply`  | 30   | 200   | `debate_answers` 트리거(`parent_id` 있음)                |
| 토론·답 신고                            | `debate_report` | 10   | 30    | `debate_reports` 트리거                                  |

- 숫자는 `public.rate_limit_rule`에만 있다. 바꾸려면 새 마이그레이션에서 이 함수를 다시 만든다. 화면 문구에는 숫자를 적지 않는다.
- 좋아요 취소, 댓글·답 삭제·수정, 토론 정리, 읽기는 세지 않는다.
- 이미 있는 행을 다시 넣는 시도도 세지 않는다. 응답을 잃은 댓글 재시도, 같은 좋아요, 같은 신고가 여기에 해당한다. 이런 시도는 429가 아니라 평소처럼 고유 제약(23505)에 걸리고, 앱은 이미 남은 댓글을 되찾는다.
- 사진 글자 읽기는 기존 `begin_photo_text_read`(하루 30장)를 그대로 쓴다.

## 동작

- 좋아요·댓글·토론은 행을 넣는 순간 DB 트리거가 센다. 앱 API를 거치지 않고 PostgREST로 바로 넣어도 같은 한도다(좋아요·댓글은 RLS로 직접 insert가 열려 있다).
- 한도를 넘으면 트리거가 `SQLSTATE PT429`, 메시지 `rate_limited`, `hint`에 창(`burst`·`daily`), `detail`에 행동 이름을 담아 거절한다. PostgREST는 이를 HTTP 429로 돌려준다. 거절된 문장은 트랜잭션째 되돌아가 거절된 시도는 세지 않는다.
- 앱 라우트는 이 거절을 `429 { code: 'rate_limited', error: '<한국어 안내>' }`와 `Retry-After`(남은 초)로 바꾼다(`lib/api/rateLimit.ts`). 안내 예: "짧은 시간에 댓글을 너무 많이 남겼어요. 10분쯤 뒤에 다시 해 주세요.", "오늘은 책을 너무 많이 찾았어요. 내일 다시 해 주세요."
- 화면: 책 검색은 결과 자리에 안내를, 좋아요는 토스트를, 댓글·토론은 각 입력 칸의 오류 문구 자리에 안내를 보여 준다.
- 로그인 세션이 없는 쓰기(서비스 롤의 정리 작업 등)는 세지 않는다.
- 책 검색·친구 찾기에서 `take_rate_limit` 호출 자체가 실패하면(마이그레이션 적용 전 등) 막지 않고 `[rate-limit] take failed` 로그만 남긴다. 기능이 멈추지 않게 하려는 선택이라, 이 로그가 보이면 제한이 꺼져 있는 것이다.

## 저장하는 것과 지우는 것

`public.rate_limit_counts`에 계정 id, 행동 이름, 창 종류, 창 시작 시각, 횟수만 남긴다. 무엇을 검색했는지, 누구에게 좋아요를 눌렀는지는 남기지 않는다. 클라이언트(anon·authenticated)는 읽지도 쓰지도 못한다.

개인정보처리방침은 이 횟수를 늦어도 이틀 안에 지운다고 적는다. 그래서 요청이 없어도 지워지도록 두 겹으로 지운다.

- **매일 정기 작업(주된 방식)**: pg_cron 작업 `readiary-rate-limit-purge`가 매일 한국 시간 00:07(UTC 15:07)에 `public.purge_rate_limit_counts()`를 부른다. 한국 날짜로 그날 자정 전에 시작한 창(어제까지의 하루 창, 자정 전의 10분 창)과 이미 끝난 10분 창의 행을 모두 지운다. 오늘 세고 있는 하루 창과 지금의 10분 창은 남는다. 그래서 어떤 행도 하루 남짓(최대 약 24시간 7분)을 넘겨 남지 않고, 한 번 실행이 빠져도 다음 날 실행이 이틀 안에 지운다. 예약은 마이그레이션이 아니라 `supabase/operations/enable-rate-limit-purge-cron.sql`에 있다(이 저장소는 마이그레이션에서 cron을 예약하지 않는다).
- **요청 때(보조)**: `take_rate_limit`이 불릴 때마다 그 사람·그 행동의 지난 창과, 누구의 것이든 이틀 지난 행을 지운다.

지우는 기준을 함수 하나(`purge_rate_limit_counts`)에 두어 계약 시험이 시각을 고정해 확인할 수 있게 했다(`supabase/tests/rate_limits_contract.sql`). 이 함수는 service_role과 소유자만 부를 수 있고 클라이언트는 부르지 못한다. 탈퇴로 `auth.users`가 지워지면 행도 함께 지워진다.

## 적용 순서

1. 마이그레이션을 프로덕션에 적용한다(사람 확인 뒤).
2. 코드를 배포한다. 코드가 먼저 나가도 책 검색·친구 찾기는 막히지 않고, 트리거가 없으니 좋아요·댓글·토론도 지금처럼 동작한다.
3. 적용 뒤 읽기 전용으로 확인한다: `rate_limit_counts`의 RLS·권한(anon·authenticated 없음), 트리거 7개, `take_rate_limit` 실행 권한(authenticated·service_role), `purge_rate_limit_counts` 실행 권한(service_role만).
4. 정기 작업을 켠다: SQL Editor에서 `supabase/operations/enable-rate-limit-purge-cron.sql`을 실행한다. pg_cron은 이미 켜져 있다(web push·계정 탈퇴 작업이 쓴다). 함수가 없으면(마이그레이션 전) 예외를 내고 멈춘다. 같은 이름의 작업을 먼저 해제하므로 다시 실행해도 작업은 하나다. 비밀값은 쓰지 않는다.
5. 등록을 확인한다:

   ```sql
   select jobname, schedule, command, active
   from cron.job where jobname = 'readiary-rate-limit-purge';
   ```

   한 줄이고 `schedule`이 `7 15 * * *`, `active`가 `true`여야 한다.

6. 다음 날 첫 실행을 확인한다(한국 시간 00:07 뒤):

   ```sql
   select d.status, d.return_message, d.start_time
   from cron.job_run_details d join cron.job j using (jobid)
   where j.jobname = 'readiary-rate-limit-purge'
   order by d.start_time desc limit 3;

   select count(*) from public.rate_limit_counts
   where window_start < ((now() at time zone 'Asia/Seoul')::date)::timestamp at time zone 'Asia/Seoul';
   ```

   `status`가 `succeeded`이고, 오늘 자정 전에 시작한 행이 0이어야 한다.

끄려면 `select cron.unschedule('readiary-rate-limit-purge');`. 끄면 요청 때의 보조 정리만 남아, 요청이 없는 동안에는 이틀을 넘길 수 있다.
