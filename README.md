# NeuroPath
**A Low-Cost, Gesture-Controlled 3D Neuroanatomy Learning Platform With Expert-Reviewed Spatial-Relationship Feedback**

* **Project Type:** Individual biomedical-engineering research project (1st-Year BME)
* **Target Completion:** Before 10 January 2027
* **Current Status:** Active prototype in development. Features and evaluation plans below represent staged milestones rather than completed or clinically validated results.

## Overview
NeuroPath is a browser-based learning platform designed to help students explore a 3D brain region (focused initially on the **brainstem**) using webcam-detected hand gestures alongside standard mouse controls, paired with spatial-relationship questions and highlighted 3D explanations.

## Current Prototype Progress
* Browser-based 3D rendering setup with Vite and Three.js
* Brainstem 3D model integration (`brain-nih3d.glb` / `brain.glb`) and structured anatomical JSON metadata (`brainstem_data.json`)
* MediaPipe Hand Landmarker integration for webcam-based rotation with smoothing and mouse fallback
* Raycasting setup for individual structure selection

## Tech Stack
* **Frontend & 3D:** HTML, CSS, JavaScript, Three.js, Vite
* **Computer Vision:** MediaPipe Tasks Vision / Hand Landmarker
* **Data & Version Control:** JSON, Git, GitHub

## Planned Next Steps
1. Display anatomical labels, descriptions, and spatial relationships in an on-screen UI panel upon structure selection.
2. Implement the 10–15 question spatial-relationship quiz with highlighted 3D explanations and view reset.
3. Obtain anatomy educator review of structure labels, orientation, and question wording.
4. Conduct a small usability/feasibility pilot (8–12 adult student volunteers) subject to institutional ethics permission and anonymized, local-only webcam processing.
