# CodeMirror 6 + React Native WebView

## Overview

For a React Native mobile application that includes a coding test or coding assessment, a reliable approach is to run **CodeMirror 6 inside a React Native WebView**.

This architecture avoids common cursor-alignment and indentation problems that can occur with React Native code-editor packages that render syntax-highlighted text separately from the underlying `TextInput`.

### Recommended Architecture

```text
React Native Application
        |
        v
React Native WebView
        |
        v
CodeMirror 6
        |
        | postMessage()
        v
React Native State
        |
        v
Coding Assessment API
        |
        v
Compile / Run / Submit
```

The React Native application remains responsible for the overall assessment UI, while CodeMirror handles only the code-editing experience.

---

## Why CodeMirror 6?

CodeMirror 6 is a modern, extensible code editor designed for browser environments. Because a React Native `WebView` provides a browser environment, CodeMirror can be embedded inside a React Native Android or iOS application.

CodeMirror handles the following internally:

- Cursor positioning
- Text selection
- Syntax highlighting
- Automatic indentation
- Line numbers
- Horizontal and vertical scrolling
- Bracket matching
- Auto-closing brackets
- Undo and redo
- Keyboard input
- Tab and Shift+Tab indentation
- Current-line highlighting
- Search functionality
- Language-specific parsing

This makes it much more suitable for building a coding-test experience than manually combining React Native `TextInput`, `Text`, and syntax-highlighting components.

---

## Problem With Some React Native Code Editors

A common React Native code-editor architecture looks like this:

```text
Syntax-highlighted <Text>
        +
Transparent <TextInput>
```

The highlighted code is rendered by one component while the actual cursor and keyboard input are controlled by another.

For example:

```text
Displayed code:
    cout << "Hello";

Actual TextInput cursor:
     |
     cout << "Hello";
```

Even small differences between the two rendering layers can cause cursor misalignment.

Typical causes include:

- `fontSize`
- `lineHeight`
- `letterSpacing`
- Font metrics
- Padding
- Tab width
- Horizontal scrolling
- Different text-rendering behavior on Android and iOS

Developers may try to synchronize values such as:

```text
inputLineHeight
highlighterLineHeight
fontSize
inputColor
highlighterColor
```

However, this does not completely eliminate the underlying architectural problem.

---

## Why CodeMirror Solves This Problem

With CodeMirror, the editor itself controls:

```text
Text rendering
     +
Syntax highlighting
     +
Cursor
     +
Selection
     +
Indentation
     +
Scrolling
```

The React Native application does not need to manually synchronize a syntax-highlighting layer with a separate input layer.

This significantly reduces cursor-positioning and indentation issues.

---

# Implementation Architecture

A coding-assessment screen can use the following structure:

```text
+----------------------------------+
| Problem: Two Sum                 |
|                                  |
| Problem description...           |
|                                  |
| Language: [ C++ v ]              |
+----------------------------------+
|                                  |
|        CodeMirror WebView        |
|                                  |
|  1  #include <iostream>          |
|  2                               |
|  3  int main() {                 |
|  4      cout << "Hello";         |
|  5  }                            |
|                                  |
+----------------------------------+
| Test Cases                       |
|                                  |
| [ Run Code ]       [ Submit ]    |
+----------------------------------+
```

Only the editor area needs to use a WebView. The rest of the screen can continue to use normal React Native components.

---

# Required Packages

## React Native WebView

Install React Native WebView:

```bash
npm install react-native-webview
```

For Expo projects, it is generally preferable to use:

```bash
npx expo install react-native-webview
```

---

## CodeMirror 6

CodeMirror is composed of modular packages.

Example installation:

```bash
npm install codemirror
npm install @codemirror/state
npm install @codemirror/view
npm install @codemirror/commands
npm install @codemirror/language
```

Install the required language packages depending on the languages supported by the coding assessment.

### C++

```bash
npm install @codemirror/lang-cpp
```

### Java

```bash
npm install @codemirror/lang-java
```

### Python

```bash
npm install @codemirror/lang-python
```

### JavaScript

```bash
npm install @codemirror/lang-javascript
```

Additional language packages can be added as required.

---

# React Native Side

The React Native component contains a `WebView` that loads the CodeMirror editor.

A simplified example:

```tsx
import React, { useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

export default function CodeEditor() {
  const [code, setCode] = useState('');

  return (
    <View style={{ flex: 1 }}>
      <WebView
        source={{ html: CODE_EDITOR_HTML }}
        javaScriptEnabled
        onMessage={(event) => {
          const updatedCode = event.nativeEvent.data;
          setCode(updatedCode);
        }}
      />
    </View>
  );
}
```

`CODE_EDITOR_HTML` contains the HTML/JavaScript application that initializes CodeMirror.

---

# CodeMirror Side

Inside the WebView, CodeMirror creates the actual editor.

Conceptually:

```javascript
const editor = new EditorView({
  state: EditorState.create({
    doc: initialCode,
    extensions: [
      basicSetup,
      cpp(),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          window.ReactNativeWebView.postMessage(update.state.doc.toString());
        }
      }),
    ],
  }),
  parent: document.getElementById('editor'),
});
```

Whenever the student changes the code, CodeMirror sends the updated source code to React Native using:

```javascript
window.ReactNativeWebView.postMessage(code);
```

React Native receives the message through:

```tsx
onMessage={(event) => {
  const code = event.nativeEvent.data;
  setCode(code);
}}
```

---

# Communication Between React Native and CodeMirror

Communication needs to work in both directions.

## CodeMirror -> React Native

Use:

```javascript
window.ReactNativeWebView.postMessage(...)
```

This can communicate events such as:

```text
CODE_CHANGED
EDITOR_READY
CURSOR_CHANGED
SELECTION_CHANGED
```

Instead of sending plain strings, a structured JSON protocol is recommended.

Example:

```javascript
window.ReactNativeWebView.postMessage(
  JSON.stringify({
    type: 'CODE_CHANGED',
    code: editor.state.doc.toString(),
  }),
);
```

React Native can then parse it:

```tsx
onMessage={(event) => {
  const message = JSON.parse(event.nativeEvent.data);

  if (message.type === 'CODE_CHANGED') {
    setCode(message.code);
  }
}}
```

---

# React Native -> CodeMirror

React Native may also need to update the editor.

Examples include:

- Changing programming language
- Loading starter code
- Resetting code
- Loading previously saved code
- Changing editor theme
- Changing font size
- Setting the editor to read-only

React Native can inject JavaScript into the WebView.

For example:

```tsx
webViewRef.current?.injectJavaScript(`
  setEditorCode(${JSON.stringify(newCode)});
  true;
`);
```

The WebView application can expose functions such as:

```javascript
window.setEditorCode = function (code) {
  // Update CodeMirror document
};
```

For a larger implementation, define a structured communication protocol rather than creating many unrelated injected JavaScript snippets.

---

# Language Switching

A coding assessment may allow users to switch between languages such as:

```text
C++
Java
Python
JavaScript
```

React Native can own the language-selection UI.

For example:

```text
Language: [ C++ v ]
```

When the user changes the language, React Native sends a message to the WebView.

Conceptually:

```json
{
  "type": "SET_LANGUAGE",
  "language": "python"
}
```

The CodeMirror application then reconfigures the language extension.

Example mapping:

```text
cpp        -> @codemirror/lang-cpp
java       -> @codemirror/lang-java
python     -> @codemirror/lang-python
javascript -> @codemirror/lang-javascript
```

---

# Starter Code

Coding assessments frequently provide starter code.

Example C++ starter code:

```cpp
class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {

    }
};
```

The backend can return starter code for each language.

Example API response:

```json
{
  "questionId": 101,
  "languages": {
    "cpp": {
      "starterCode": "class Solution { ... }"
    },
    "java": {
      "starterCode": "class Solution { ... }"
    },
    "python": {
      "starterCode": "class Solution: ..."
    }
  }
}
```

React Native loads the appropriate starter code into CodeMirror when the assessment or selected language changes.

---

# Running Code

CodeMirror should **not compile or execute arbitrary assessment code directly inside the mobile application**.

Its responsibility is editing.

The execution flow should normally be:

```text
Student writes code
       |
       v
CodeMirror
       |
       v
React Native
       |
       v
Run Code API
       |
       v
Backend / Sandbox
       |
       v
Compiler / Runtime
       |
       v
Execution Result
       |
       v
React Native UI
```

Example request:

```json
{
  "questionId": 101,
  "language": "cpp",
  "code": "class Solution { ... }"
}
```

Example response:

```json
{
  "status": "success",
  "testCasesPassed": 3,
  "totalTestCases": 4,
  "executionTime": 124,
  "output": "..."
}
```

---

# Submitting Code

The Submit button can use the same code stored in React Native state.

```text
CodeMirror
    |
    | CODE_CHANGED
    v
React Native state
    |
    +---- Run Code
    |
    +---- Submit Code
```

This means other assessment components do not need direct access to CodeMirror internals.

---

# Recommended Features

For a mobile coding assessment, useful CodeMirror features include:

## Essential

- Syntax highlighting
- Line numbers
- Auto indentation
- Tab indentation
- Auto-closing brackets
- Bracket matching
- Undo / redo
- Horizontal scrolling
- Vertical scrolling
- Multiple programming languages

## Useful Enhancements

- Current-line highlighting
- Search
- Replace
- Custom font size
- Dark/light theme
- Read-only mode
- Error markers
- Keyboard shortcuts
- Persisted code

---

# Mobile-Specific Considerations

Embedding a browser-based code editor inside a mobile WebView still requires mobile testing.

Pay particular attention to:

- Android software keyboard behavior
- iOS keyboard behavior
- WebView resizing when the keyboard opens
- Horizontal scrolling
- Selection handles
- Copy/paste
- Long press
- Tab handling on software keyboards
- Hardware keyboard support
- Orientation changes
- Large source files
- WebView memory usage
- Focus management

Test the editor on real Android and iOS devices, not only emulators.

---

# Performance

Avoid sending the entire source code to React Native unnecessarily on every operation if performance becomes an issue.

For normal coding-assessment files, sending updates on document changes is usually acceptable. For larger documents, updates can be debounced.

Example concept:

```text
User typing
   |
   v
CodeMirror update
   |
   v
300 ms debounce
   |
   v
postMessage()
   |
   v
React Native state
```

This prevents excessive bridge communication while the user is typing quickly.

---

# Suggested Project Structure

A clean structure could look like:

```text
src/
  components/
    code-editor/
      CodeEditor.tsx
      editorBridge.ts
      editorTypes.ts

  screens/
    CodingAssessmentScreen.tsx

  services/
    CodingAssessmentAPI.ts

web-editor/
  src/
    editor.ts
    languages.ts
    bridge.ts
    theme.ts

  index.html
```

Responsibilities:

```text
CodeEditor.tsx
    -> WebView wrapper

editorBridge.ts
    -> React Native/WebView communication

editor.ts
    -> CodeMirror initialization

languages.ts
    -> Programming-language extensions

CodingAssessmentAPI.ts
    -> Run/submit API requests
```

---

# Recommended Data Flow

```text
                     +------------------+
                     | Assessment API   |
                     +--------+---------+
                              |
                        question data
                              |
                              v
+------------------------------------------------+
|             React Native Screen                |
|                                                |
|  Problem Description                           |
|                                                |
|  Language Selector                             |
|          |                                     |
|          v                                     |
|  +-------------------------------+             |
|  | WebView                       |             |
|  |                               |             |
|  |       CodeMirror 6            |             |
|  |                               |             |
|  +---------------+---------------+             |
|                  |                             |
|             CODE_CHANGED                       |
|                  |                             |
|                  v                             |
|            React Native State                  |
|                  |                             |
|           +------+-------+                     |
|           |              |                     |
|           v              v                     |
|       Run Code        Submit Code              |
+-----------+--------------+---------------------+
            |              |
            v              v
       Backend execution / assessment APIs
```

---

# CodeMirror vs Monaco for This Use Case

Monaco Editor is the editor technology behind VS Code and is extremely capable. However, Monaco is primarily designed for desktop/browser IDE-like experiences and is not officially targeted at mobile browsers.

CodeMirror 6 is generally a better starting point for an embedded mobile coding editor because it is comparatively lightweight and modular.

| Feature                  | CodeMirror 6    | Monaco           |
| ------------------------ | --------------- | ---------------- |
| Syntax highlighting      | Yes             | Yes              |
| Multiple languages       | Yes             | Yes              |
| Line numbers             | Yes             | Yes              |
| Auto indentation         | Yes             | Yes              |
| Autocomplete             | Yes             | Yes              |
| Mobile embedding         | Better suited   | More challenging |
| Bundle size              | Smaller/modular | Larger           |
| VS Code-like features    | Moderate        | Excellent        |
| React Native integration | Via WebView     | Via WebView      |

For a coding assessment rather than a complete mobile IDE, CodeMirror provides a good balance between editor capability and complexity.

---

# Why Not Continue With a Native TextInput-Based Editor?

A native approach can work for simple code entry, but sophisticated code editing becomes difficult because React Native's `TextInput` is a general-purpose text control rather than a code-editor engine.

A custom implementation would eventually need to solve:

```text
Cursor positioning
Syntax highlighting
Selection
Indentation
Tabs
Bracket matching
Scrolling synchronization
Line numbers
Autocomplete
Language parsing
Keyboard behavior
```

CodeMirror already solves most of these problems.

Therefore, instead of building:

```text
React Native TextInput
+ SyntaxHighlighter
+ custom cursor fixes
+ scroll synchronization
+ indentation logic
```

use:

```text
React Native
     |
     v
WebView
     |
     v
CodeMirror 6
```

---

# Final Recommendation

For a React Native Android/iOS coding-assessment application, use:

```text
React Native
   +
react-native-webview
   +
CodeMirror 6
   +
CodeMirror language packages
   +
Structured WebView message bridge
   +
Backend code-execution API
```

Keep the assessment interface native and use the WebView only for the editor.

The key benefit is that **CodeMirror controls both the visible code and the actual editing/cursor behavior**, eliminating the need to synchronize a transparent React Native `TextInput` with a separate syntax-highlighted text layer.

This architecture is significantly more robust for cursor alignment, indentation, syntax highlighting, and multi-language coding tests on Android and iOS.
