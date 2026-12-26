# 개발자용 수동 설치 안내

일반 사용자는 [Chrome 웹 스토어에서 설치](https://chromewebstore.google.com/detail/bboiaojhacijopijdleimokijdefiplb)해 주세요. 스토어 설치판은 브라우저가 자동으로 업데이트합니다.

이 문서는 소스코드를 직접 수정하거나 개발 버전을 시험할 때 사용하는 방법입니다. 수동 설치판은 웹 스토어를 통한 자동 업데이트가 되지 않습니다.

## 파일 받기

1. [GitHub Releases](https://github.com/masudaayano156/weverse-korean-translation-overlay/releases)에서 시험할 버전을 선택합니다.
2. **Assets**에서 해당 버전의 배포용 ZIP을 받습니다. 배포용 ZIP이 없으면 **Source code (zip)**을 받아도 됩니다.
3. 받은 ZIP의 압축을 풀고, `manifest.json` 파일이 바로 들어 있는 폴더를 확인합니다. 폴더 안에 같은 이름의 폴더가 한 번 더 있으면 안쪽 폴더를 사용합니다.

아직 릴리스되지 않은 최신 소스를 시험하려면 [저장소](https://github.com/masudaayano156/weverse-korean-translation-overlay)의 **Code → Download ZIP**으로 받을 수 있습니다. 이 소스는 스토어 배포판과 다를 수 있습니다.

압축파일 안에서 설치하지 말고 먼저 압축을 풀어 주세요. 설치 후에도 해당 폴더를 유지해야 합니다.

## Chrome 설치

1. 주소창에 `chrome://extensions`를 입력합니다.
2. 오른쪽 위의 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다**를 누릅니다.
4. `manifest.json`이 바로 들어 있는 폴더를 선택합니다.
5. **Weverse·Instagram·YouTube 한국어 라이브 번역 오버레이**가 목록에 나타나는지 확인합니다.
6. 개인정보 안내를 읽고 사용에 동의한 뒤, 열려 있던 위버스·Instagram·YouTube 방송 페이지를 새로고침합니다.

## Microsoft Edge 설치

1. 주소창에 `edge://extensions`를 입력합니다.
2. **개발자 모드**를 켭니다.
3. **압축 풀린 파일 로드** 또는 **압축해제된 확장 로드**를 누릅니다.
4. `manifest.json`이 바로 들어 있는 폴더를 선택합니다.
5. 개인정보 안내를 읽고 사용에 동의한 뒤 방송 페이지를 새로고침합니다.

## 수동 설치판 업데이트

1. 수정 중인 소스가 있다면 먼저 별도로 보관합니다.
2. 새 버전 ZIP을 받아 압축을 풉니다.
3. 브라우저에서 이미 불러오고 있는 확장프로그램 폴더의 파일을 새 버전 파일로 갱신합니다.
4. `chrome://extensions` 또는 `edge://extensions`에서 해당 확장의 새로고침 버튼을 누릅니다.
5. 열려 있던 위버스·Instagram·YouTube 방송 페이지도 새로고침합니다.

## 스토어 설치판으로 전환할 때

- 웹 스토어 설치판과 수동 설치판을 동시에 켜면 번역창이 중복으로 나타날 수 있습니다. 사용할 설치판 하나만 켜 주세요.
- 두 설치판은 별도 확장으로 취급될 수 있으므로 기존 설정이 자동으로 옮겨진다고 보장할 수 없습니다. 필요한 설정을 확인해 두고 스토어 설치판에서 다시 설정해 주세요.

[메인 설명으로 돌아가기](README.md)
