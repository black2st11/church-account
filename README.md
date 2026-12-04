# 쉴만한교회 회계

Next.js 앱 한 개에서 로그인, 데스크톱 회계 입력, 모바일 QR 입력, 주간·디모데 엑셀 및 XML 출력을 제공합니다. Node.js 24를 사용합니다. `npm test`는 독립된 테스트 DB를 사용하며 `npm run build`는 배포 빌드를 만듭니다.

## 로컬 테스트

```sh
npm ci
npm run dev:local
```

터미널에 표시된 로컬 주소(기본 http://127.0.0.1:3000)에서 `tester` / `local-test`로 로그인합니다. 최초 실행 날짜에 샘플 헌금 10,000원 한 건이 있습니다. 입력·수정·복구를 시험하거나 출력 메뉴에서 엑셀·XML을 다운로드할 수 있습니다.

입력한 데이터는 `.local-test/accounting.sqlite`에 보관됩니다. Ctrl+C로 중지하고 같은 명령으로 재시작하면 다시 로그인해 이어서 사용할 수 있습니다. 이 모드는 로컬 SQLite로 DB와 보고서를 처리하며 클라우드 자격 증명이 필요하지 않습니다.

## Vercel

이 저장소를 Next.js 프로젝트로 지정하고 기존 CRA용 Build Command 및 Output Directory 재정의를 해제합니다. API는 같은 도메인의 `/api`에 있습니다. 환경 변수는 모두 서버 전용입니다.

| 변수 | 용도 |
| --- | --- |
| CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_DATABASE_ID, CLOUDFLARE_TOKEN | Django 테이블이 있는 Cloudflare D1. 토큰에 해당 DB 읽기·쓰기 권한 필요 |
| JWT_SIGNING_KEY | HS256 서명 키(32바이트 이상). 새 앱에서 발급하는 모든 토큰에 사용할 난수 키 |
| LEGACY_JWT_SIGNING_KEY, JWT_CUTOVER_AT | 기존 세션을 이전할 때만 설정. 기존 Django 서명 키와 운영 전환 시각(시간대 포함 ISO 8601) |
| AWS_S3_REGION, S3_BUCKET | 보고서를 저장할 리전과 버킷 |
| AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY | 해당 버킷의 excel/ 및 xml/ 경로에 대한 PutObject, GetObject 권한 |

기존 D1 스키마와 Django 기본 PBKDF2 계정을 그대로 사용합니다. 데이터를 복사하거나 마이그레이션을 실행하지 않습니다. 활성 상태는 accounting_status 테이블의 기존 '활성' 값을 따릅니다. 보고서는 고유한 객체 키로 저장하고 5분 동안 유효한 서명 URL을 발급합니다. 버킷 정책도 비공개로 설정해야 합니다.

Preview에는 테스트 D1과 별도 S3 버킷을 연결합니다. 로그인, 날짜별 입력·수정·복구, 실제 기기의 QR 인식, 디모데 파일 가져오기 및 주간 출력물을 확인한 뒤 운영 도메인을 전환합니다. 이전 배포와 Lambda는 전환 검증이 끝날 때까지 롤백용으로 유지합니다.


## 기존 로그인 유지

운영 도메인과 D1 사용자 테이블을 그대로 사용합니다. Production에 새 `JWT_SIGNING_KEY`를 설정하고, 기존 Django의 `SIMPLE_JWT["SIGNING_KEY"]`를 `LEGACY_JWT_SIGNING_KEY`에 넣습니다. `JWT_CUTOVER_AT`은 기존 서비스의 토큰 발급을 끝내고 새 앱으로 전환하는 실제 시각으로 설정합니다. UTC 표기는 `YYYY-MM-DDTHH:mm:ssZ` 형식입니다.

기존 브라우저의 유효한 refresh 토큰은 전환 시각부터 최대 30일 동안 자동 교환됩니다. 새 토큰은 기존 세션 만료 시각을 넘기지 않습니다. 기존 access 토큰은 회계 API 인증에 사용할 수 없습니다. 구 키를 가진 사람은 교환 가능한 토큰을 만들 수 있으므로 유출이 의심되면 교환을 끄고 재로그인을 사용합니다. 교환 기간이 끝나면 두 전환용 변수를 삭제하고 재배포합니다.
