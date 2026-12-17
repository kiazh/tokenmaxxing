# Three.js V8 Engine Interactive 3D Simulator Development Specification

## 1. Project Goal

Using Three.js and TypeScript, develop a high-quality real-time 3D simulator that visualizes the internal structure and operating principles of a real automotive **90-degree V8 four-stroke gasoline engine**.

It must not be a simple 3D model viewer: it must implement the actual kinematic relationships of the engine, crankshaft rotation, piston reciprocation, connecting rod motion, valve opening/closing, and firing order.

The final result must be an engine-operation education and mechanical-engineering simulation application that the user can operate directly in a web browser.

**Core principle: implement motion based on real mechanical structure, not showpiece animation.**

## 2. Development Environment

- Latest stable version of Three.js
- TypeScript
- Vite
- WebGL-based GPU acceleration
- OrbitControls camera
- Custom GLSL shaders or Three.js PBR materials
- HTML/CSS-based Korean-language control UI
- Local Windows environment
- Take advantage of NVIDIA RTX 5090 performance

Basic mechanical parts must be generated in code so the project runs without external 3D models. Use procedural modeling techniques where needed.

## 3. Basic Engine Specifications

Engine type: 90° V8, four-stroke gasoline engine

- Number of cylinders: 8
- Left and right banks: 4 each
- Crankshaft: cross-plane
- Crank pins: 4, arranged at 90-degree phases
- Pistons: 8
- Connecting rods: 8
- Camshafts: 1 per bank, 2 total
- Valves: 1 intake and 1 exhaust per cylinder, 16 total
- Firing interval: 90 degrees of crankshaft rotation
- Full operating cycle: 720 degrees

Cylinder numbering: one bank is 1, 3, 5, 7; the opposite bank is 2, 4, 6, 8.

Firing order:

**1 → 8 → 4 → 3 → 6 → 5 → 7 → 2**

Implement cross-plane crank phasing and a four-stroke cycle that satisfy this order.

The engine rotates at a constant speed by default, and when RPM changes, the motion speed of all linked parts must change together.

## 4. 3D Modeling Requirements

Create each of the following parts as an independent Three.js Object3D group.

### A. Engine Block

- Aluminum alloy material
- Both cylinder banks tilted at 45 degrees
- 8 cylinder bores
- Cylinder heads
- Crankcase
- Oil pan
- Valve covers
- Intake manifold
- Exhaust manifold

Build the outer engine structure realistically, but support opacity control and a cutaway representation so that internal parts are not hidden.

### B. Pistons

Model each cylinder's piston like a real mechanical part.

- Piston head
- Piston skirt
- Piston ring grooves
- Piston rings
- Piston pin

Each piston must reciprocate exactly along its cylinder center axis.

Compute piston motion with slider-crank kinematics that account for the actual connecting-rod length, not a simple sine wave.

### C. Connecting Rods

- Big end
- Small end
- Rod body
- Bearing section

Connecting rods must connect the piston pin and crank pin exactly.

When the crankshaft rotates, the rods must tilt naturally and maintain a constant length.

Pistons or connecting rods must not leave their cylinders, and connections between parts must not break apart.

### D. Crankshaft

Implement a real V8 cross-plane structure.

- Main journals
- Crank pins
- Crank webs
- Counterweights
- Flywheel

The crankshaft rotates about the engine's longitudinal axis.

Account for the structure where corresponding cylinders in the two banks share a crank pin, and arrange the rods so there is no axial interference between connecting rods.

### E. Camshafts and Valves

Implement intake and exhaust valve motion.

- Camshaft rotation
- Cam lobes
- Intake valves
- Exhaust valves
- Valve springs
- Valve lifters or followers

Set camshaft rotational speed to exactly 1/2 of the crankshaft speed.

Valves open and close according to the engine's four-stroke cycle, linked to the intake, compression, power, and exhaust strokes.

The operating relationships between parts must be based on real kinematics.

## 5. Engine Kinematics Implementation

This is the most important part of the project.

Do not play arbitrary animation each frame; calculate the positions of all engine parts from a single crankshaft rotation angle.

Reference variables:

- crankAngle: crankshaft rotation angle
- crankRadius: crank radius
- connectingRodLength: center-to-center connecting rod length
- bankAngle: bank angle
- cylinderPhase: crank phase for each cylinder
- cycleAngle: rotation angle within the 720-degree cycle

Compute piston position with slider-crank kinematics.

Let u be the cylinder-axis unit vector, v its perpendicular vector, and q the crank-pin position. The axial position s of the piston pin follows:

s = dot(q, u) + sqrt(L² - dot(q, v)²)

where L is the center-to-center connecting rod length; keep the coordinate system and crank-center reference consistent.

Implement the connecting rod so that it rotates to connect the crank-pin center and the piston-pin center.

**Required verification conditions**

1. Every piston stays on its cylinder center axis.
2. Both ends of every connecting rod connect exactly to the real pin centers.
3. The center-to-center rod length stays constant during rotation.
4. The phase relationship between crank pins and journals matches the cross-plane structure.
5. Each cylinder performs exactly one power stroke during 720 degrees.
6. Firing intervals match the actual TDC of the crank mechanism.

Write automated tests to verify these conditions if needed.

## 6. Four-Stroke Cycle Visualization

Distinguish each cylinder's state among these four:

**Intake → Compression → Power → Exhaust**

Visualize gas flow inside each cylinder according to its stroke.

- Intake: blue translucent particles flow into the cylinder
- Compression: visual effect of the fuel-air mixture being compressed
- Power: red and orange combustion effect
- Exhaust: gray or orange particles are discharged through the exhaust port

Ignition occurs at each cylinder's compression top dead center in the 720-degree cycle.

Tune combustion visual effects so they do not obscure the screen excessively.

Support a cylinder opacity option so internal combustion state can be observed even when the engine exterior is opaque.

## 7. Camera and Visual Quality

Aim for a result resembling a high-quality technical demonstration video.

### Rendering

- Metallic PBR materials
- Roughness / metalness control
- Shadows and ambient occlusion
- Ambient lighting and studio lighting
- Soft highlights
- Detailed curved surfaces and bevels
- Mesh optimization that accounts for frame rate
- High-resolution rendering support

### Camera

- Mouse drag: 360-degree rotation
- Wheel: zoom in and out
- Right-click drag: pan camera
- Full engine view
- Front view
- Side view
- Top view
- Crankshaft close-up
- Camera tracking a specific cylinder

Implement camera transitions with smooth animation.

## 8. User Interface

Design the screen like a high-end automotive engine simulator.

Place engine information on the left and the control panel on the right.

### Basic Controls

- Engine start / stop
- RPM slider: 0–8,000 RPM
- Slow motion: 0.1x / 0.25x / 0.5x / 1x
- Direct crankshaft angle control: 0–720°
- Frame-by-frame or 1-degree Step
- Engine rotation direction indicator
- Current firing cylinder indicator
- Current crank rotation angle display

### Model Display Options

- Show / hide engine block
- Engine block opacity control
- Show / hide cylinder heads
- Show / hide pistons
- Show / hide connecting rods
- Show / hide crankshaft
- Show / hide camshafts
- Show / hide valves
- Show / hide combustion visual effects

### Advanced Features

**Exploded View**

When the button is pressed, engine parts smoothly separate along their own axes so the internal components can be seen at a glance.

When restored, all parts must return to their exact assembled positions.

**Cylinder Focus**

When a cylinder number is selected, that cylinder's piston and connecting rod are highlighted and the remaining parts are shown semi-transparently.

**X-ray Mode**

The engine block is shown semi-transparently and internal moving parts are shown opaquely.

**Section View**

Support a cutaway mode that shows an engine cross-section. Where possible, use real geometric clipping and distinguish it from merely hiding parts.

## 9. Real-Time Information HUD

Display the following information on screen:

- Current RPM
- Crank angle
- Camshaft angle
- Current firing cylinder
- Firing order
- Stroke state of each cylinder
- Piston position
- Piston reciprocating velocity
- Real-time FPS

Also display a simple diagram representing the engine's 8 cylinders.

Express each cylinder's current state with color, updating in real time as the crank rotates.

Do not present torque, pressure, or power values that are not backed by real physical calculations as if they were measured values.

## 10. Code Structure

Design the code separated by function.

Example:

src/
- main.ts
- core/EngineSimulation.ts
- core/EngineKinematics.ts
- core/FourStrokeCycle.ts
- components/EngineBlock.ts
- components/Piston.ts
- components/ConnectingRod.ts
- components/Crankshaft.ts
- components/Camshaft.ts
- components/ValveAssembly.ts
- effects/CombustionEffect.ts
- controls/EngineControls.ts
- ui/EngineHUD.ts
- scene/SceneManager.ts
- scene/CameraController.ts

Objects share common engine state and use the engine's crank rotation angle as the Single Source of Truth.

Separate rendering FPS handling from physics-calculation time handling so the engine's rotational state remains consistent even when frame rate changes.

Do not arbitrarily interpolate part positions each frame; apply the results of kinematic calculations.

## 11. Performance Targets

Optimize so the application runs smoothly on an RTX 5090 desktop environment.

- Default 1920×1080 resolution
- Target 60+ FPS
- Support 4K environments if possible
- Use GPU acceleration
- Do not unnecessarily recreate geometry
- Share materials and geometry
- Optimize particles and draw calls
- Use requestAnimationFrame
- Handle viewport resizing with ResizeObserver

Do not confuse screen frame rate with the engine's physical rotational speed when RPM increases.

## 12. Additional Extension Features

After completing the basic features, implement the following:

1. Engine sound synchronized with crankshaft rotation
2. Proper firing-order animation
3. Educational mode where only a specific cylinder operates
4. Animation that disassembles and reassembles the engine structure step by step
5. Ability to record the engine operating state
6. High-resolution PNG screenshots
7. 360-degree auto-rotating presentation mode

If there is no real engine recording, state explicitly that the sound is synthesized. Implement recording so it works properly in browsers that support it.

## 13. Development Order

Proceed in the following order:

**Step 1: Project setup**

Create a Vite + Three.js + TypeScript project and implement the basic scene, camera, and lighting.

**Step 2: Core engine mechanical structure**

Create the crankshaft, 8 pistons, 8 connecting rods, and the V-type cylinder block.

**Step 3: Accurate kinematics verification**

Verify piston and rod positions over the full 720-degree range, and confirm the crank-pin and ignition TDC relationships.

**Step 4: Four-stroke cycle and valve system**

Implement the engine cycle, firing order, and camshaft/valve motion.

**Step 5: Visual quality improvement**

Add metallic materials, lighting, cutaways, transparency, and combustion effects.

**Step 6: UI development**

Complete RPM control, section mode, part visibility toggles, exploded mode, and camera controls.

**Step 7: Actual execution and quality verification**

Verify the build and browser run; if possible, capture screenshots from multiple angles with Playwright and fix visual defects.

## 14. Final Completion Conditions

The project is considered complete when the following conditions are satisfied:

- The 8 cylinders maintain the exact 90-degree V layout.
- When the crankshaft rotates, all 8 pistons reciprocate with the correct phase.
- Connecting rods connect exactly and move according to real kinematics.
- Each cylinder's intake, compression, power, and exhaust strokes are distinguishable.
- Camshafts rotate at 1/2 the crankshaft speed.
- Firing order matches the specified V8 order.
- The user can freely inspect the internal structure and adjust rotation speed.
- Engine disassembly and transparency features work properly.
- There are no TypeScript build errors or browser runtime errors.

**Important: do not stop at a simple prototype or 8 moving cylinders. Complete a 3D simulator detailed enough to understand the internal mechanisms of a real automobile engine.**

Investigate and verify what is needed on your own, but prioritize real physical validity and operational stability over visual effects.

When all work is finished, report in Korean on how to run the project, implemented features, verification results, and remaining limitations.
