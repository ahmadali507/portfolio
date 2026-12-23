---
title: 'EchoSign'
summary:
  value: 'Turns sign-language gestures captured by a webcam into text and speech, with chat and social features.'
  placeholder: false
featured: false
order: 8
status:
  value: 'shipped'
  placeholder: false
role:
  value: 'Main developer, designer, and software engineer, from the first line to production'
  placeholder: false
year:
  value: 2025
  placeholder: true
stack:
  value: ['FastAPI', 'Python', 'MongoDB', 'Express', 'React', 'Node.js', 'Socket.io', 'Docker', 'AWS']
  placeholder: false
problem:
  value: 'Someone who signs and someone who does not have no language in common unless a third person interprets.'
  placeholder: true
outcome:
  value: 'A sign caught by the webcam becomes a word on screen, and the word becomes speech that can be exported. Typed text turns into speech the same way.'
  placeholder: true
links:
  - label: 'Project link'
    url: '#'
    placeholder: true
hook: 'Sign in front of a camera and the words appear, as text and as speech.'
signature:
  title: 'Gestures classified as they happen'
  text: 'An AI pipeline classifies sign language gestures in real time and turns them into text and speech.'
strengths:
  - title: 'Recognition in its own service'
    text: 'A Python service classifies the gestures and the web app handles everything around it, so each can change without the other.'
  - title: 'Two ways in, one voice out'
    text: 'A captured sign and a typed sentence end in the same place: a voice to choose and an audio file to export.'
  - title: 'A live community beside the model'
    text: 'A real-time chat built on sockets sits next to the recognition tool.'
  - title: 'Deployed in containers'
    text: 'The services ship as Docker containers on AWS.'
features:
  - 'Gesture recognition from a webcam'
  - 'Recognized words shown as text'
  - 'Text to voice, with a choice of voice'
  - 'Audio export'
  - 'Live community chat'
proves:
  value: 'I can put a recognition model behind a camera in the browser and build the product around it: accounts, chat, and deployment.'
  placeholder: true
media:
  placeholder: false
public: true
placeholder: false
---

EchoSign pairs a Python recognition service with a web app. The service classifies sign language gestures in real time, and the app adds a live chat community beside it.

It is deployed on AWS with Docker.
