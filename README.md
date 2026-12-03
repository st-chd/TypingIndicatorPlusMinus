# Typing Indicator+-

캐릭터가 답장을 쓰는 동안 채팅 아래에 "입력 중..." 표시를 띄워 주는 SillyTavern 확장입니다.

Loggo의 [Typing Indicator+](https://github.com/Loggo-presets/TypingIndicatorPlus)을 가져와 고친 버전입니다. 라이선스는 원본과 같은 AGPL-3.0입니다([LICENSE](LICENSE)).

## 설치

SillyTavern의 확장 메뉴에서 **Install Extension**을 누르고 아래 주소를 넣으면 됩니다.

```
https://github.com/st-chd/TypingIndicatorPlusMinus
```

원본 Typing Indicator+와 같이 켜 두지 마세요. 원본을 사용중이라면 원본을 삭제 후 이 확장을 설치하세요. 이 경우 원본 설정을 처음 한 번 그대로 가져옵니다.

## 변경 사항

- 설정 화면을 한국어로 바꿨습니다.
- 설정 화면 위쪽에 미리보기가 있습니다. 지금 연 채팅의 캐릭터로 보여 줍니다.
- 스타일에 그림자 끄기, 테두리(두께,모양,색), 배경색, 글자색을 넣었습니다. 색은 캐릭터와 사용자를 따로 정합니다.
- 테두리 색에서 `테마 따라가기`를 체크하면 SillyTavern 테마의 테두리 색을 따라갑니다.
- 색 고르는 창을 SillyTavern 기본 색 선택기로 바꿨습니다. 투명도도 정할 수 있습니다.
- 위치(하단 고정, 메시지 뒤, 떠 있음)를 사용자 표시에도 적용합니다.
- `떠 있음`은 입력창 바로 위에 뜨고, 입력창 높이가 바뀌면 따라 움직입니다. 캐릭터 표시는 `왼쪽 정렬`, 사용자 표시는 `오른쪽 정렬`로 옮길 수 있고, 둘이 겹치면 위아래로 쌓입니다.
- 좁은 화면에서 사용자 표시의 `오른쪽 정렬`이 풀리던 문제를 고쳤습니다.
- 말풍선 스타일에 바깥 배경을 투명하게 하는 옵션을 넣었습니다. 사용자 표시를 오른쪽에 둘 때는 말풍선 꼬리도 오른쪽으로 갑니다.
- 고른 스타일에서 동작하지 않는 옵션은 숨깁니다.
- 스타일 제목 옆의 초기화 버튼을 누르면 스타일 설정을 처음 값으로 되돌립니다.
- 입력 중 문구를 캐릭터별, 페르소나별로 따로 정할 수 있습니다.
- 직접 고른 소리 파일을 `user/files`에 저장합니다. 소리 파일을 고르고 지우는 버튼도 고쳤습니다.
- 확장 관리 화면의 데이터 정리 버튼(빗자루 아이콘)으로 이 확장의 데이터를 지울 수 있습니다.

## 크레딧

- [Typing Indicator](https://github.com/SillyTavern/Extension-TypingIndicator): Cohee1207
- [Typing Indicator+](https://github.com/Loggo-presets/TypingIndicatorPlus): Loggo

`sounds/` 폴더의 소리 파일은 Typing Indicator+ 그대로입니다. 출처와 라이선스는 원본을 따릅니다.

---
모든 수정사항은 Claude로 이루어졌습니다.

<details>
<summary><b>이 항목은 Typing Indicator+의 원본 README입니다.</b></summary>

# Typing Indicator+ ✨

An enhanced typing indicator extension for SillyTavern with multiple visual styles, sound effects, and extensive customization options.

---

## ✨ Features

### Visual Styles
Choose from **7 unique styles** to match your chat aesthetic:

| Style | Preview |
|-------|---------|
| Classic | <img width="177" alt="Classic" src="https://github.com/user-attachments/assets/e6b928e8-b866-4356-986f-53337f305b13" /> |
| Speech Bubble | <img width="162" alt="Speech Bubble" src="https://github.com/user-attachments/assets/060d32c7-b222-4397-ab75-a933b500e3b8" /> |
| Bouncing Dots | <img width="152" alt="Bouncing Dots" src="https://github.com/user-attachments/assets/322016a3-4aea-4eda-b628-4848235f2209" /> |

### Position Options
- **Bottom (Sticky)** - Stays at the bottom of the chat
- **Inline** - Appears after messages
- **Floating** - Overlay style

<img width="1217" alt="Inline Position" src="https://github.com/user-attachments/assets/80d7d0c1-cd11-4f4a-b609-66d3c05423c5" />
<img width="1213" height="129" alt="image" src="https://github.com/user-attachments/assets/f618a76b-9004-48c5-a0f3-1d8eb4ab70af" />


### Core Features
- 🎨 **4 Animation Themes** - Smooth, Playful, Minimal, Wave
- 🖼️ **Avatar Support** - Display character or persona avatars
- 🔊 **Sound Effects** - Multiple themes with volume control
- ⏸️ **Realistic Pauses** - Simulate natural typing behavior
- 🌊 **Streaming Support** - Works with streaming enabled
- 💎 **Glassmorphism Design** - Premium blur and gradient effects

### v3.0 Features
- 🧠 **Smart Thinking Detection** - Automatically shows "Thinking..." during AI reasoning

| Style | Preview |
|-------|---------|
| Thinking version | <img width="190" height="49" alt="image" src="https://github.com/user-attachments/assets/7e95ea7b-9a5d-46b2-9611-eea9825c1b1c" /> |

- 🌈 **Gradient Support** - Gradient glow and name colors
- ↔️ **User Indicator Right Alignment** - Align to match chat layout
- ✨ **Premium Color Pickers** - Circular, modern design

---

## 📦 Installation

### Option 1: Install from URL (Recommended)
1. Open SillyTavern → **Extensions** panel
2. Click **Install Extension**
3. Paste: `https://github.com/Loggo-presets/TypingIndicatorPlus`

### Option 2: Manual Install
Copy this folder to:
```
SillyTavern/public/scripts/extensions/third-party/
```

---

## ⚙️ Settings

Access via **Extensions → Typing Indicator+**

### General
| Setting | Description |
|---------|-------------|
| Enabled | Toggle the indicator on/off |
| Visual Style | Choose from 7 styles |
| Position | Bottom, Inline, or Floating |
| Animation Theme | Smooth, Playful, Minimal, Wave |

### Character Indicator
| Setting | Description |
|---------|-------------|
| Typing Text | Custom message with `{{char}}` placeholder |
| Show Avatar | Display character avatar |
| Show Thinking | Enable "Thinking..." detection |
| Thinking Text/Icon | Customize thinking appearance |

### User Indicator
| Setting | Description |
|---------|-------------|
| Enable | Show indicator when you type |
| Align Right | Position on right side of chat |
| User Text | Custom message with `{{user}}` placeholder |

### Visual Effects
| Setting | Description |
|---------|-------------|
| Enable Glow | Glowing border effect |
| Gradient Glow | Two-color gradient glow |
| Gradient Names | Gradient text for names |

### Sound & Advanced
| Setting | Description |
|---------|-------------|
| Typing Sounds | Enable sound effects |
| Sound Theme | iOS, Mechanical, Retro, Soft |
| Simulate Pauses | Random typing pauses |
| Mobile Mode | Optimized for mobile devices |

---

## � Changelog

### v3.0.0
**New Features:**
- 🧠 Smart Thinking Detection with custom text/icon
- 🌈 Gradient Glow and Gradient Name support
- ↔️ User Indicator Right Alignment option
- ✨ Reorganized Settings UI with 5 categories
- 🎨 Premium circular color pickers

**Bug Fixes:**
- Fixed premature hiding during long generations
- Fixed "stuck" thinking state issues
- Fixed CSS syntax errors
- Improved theme compatibility

### v2.0.0
- Complete rewrite with premium features
- 7 visual styles, 4 animation themes
- Character avatar support
- Position options (Bottom, Inline, Floating)
- Sound effects with multiple themes
- Pause simulation
- Streaming compatibility
- Glassmorphism UI design

### v1.0.0
- Initial release (fork of Cohee1207's extension)

---

## 🙏 Credits

### Original Creator
This extension is a fork of **Typing Indicator** by **Cohee1207**.

- 👤 [Cohee1207](https://github.com/Cohee1207)
- 📦 [Original Repository](https://github.com/SillyTavern/Extension-TypingIndicator)

All credit for the original concept goes to Cohee1207.
</details>