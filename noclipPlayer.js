import { Axis, FreeCamera, Vector3 } from "@babylonjs/core";

const movementKeys = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "Space",
  "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight",
]);

export class NoclipPlayer {
  constructor(scene, canvas, {
    position = new Vector3(0, 4, -8),
    speed = 12,
    sprintMultiplier = 3,
    mouseSensitivity = 2000,
  } = {}) {
    this.canvas = canvas;
    this.speed = speed; // World units per second.
    this.sprintMultiplier = sprintMultiplier;
    this._document = canvas.ownerDocument;
    this._window = this._document.defaultView;
    this._keys = new Set();
    this._forward = Vector3.Zero();
    this._right = Vector3.Zero();
    this._movement = Vector3.Zero();

    this.camera = new FreeCamera("noclipCamera", position.clone(), scene);
    this.camera.checkCollisions = false;
    this.camera.applyGravity = false;
    this.camera.inertia = 0;
    this.camera.minZ = 0.05;
    this.camera.angularSensibility = mouseSensitivity;
    // Handle movement here; keep Babylon's mouse-look input.
    this.camera.inputs.removeByType("FreeCameraKeyboardMoveInput");
    this.camera.attachControl(canvas, false);
    scene.activeCamera = this.camera;

    this._onKeyDown = (event) => {
      if (!movementKeys.has(event.code) || event.metaKey || event.altKey) return;
      event.preventDefault();
      this._keys.add(event.code);
    };
    this._onKeyUp = (event) => this._keys.delete(event.code);
    this._clearKeys = () => this._keys.clear();
    this._onPointerLockChange = () => {
      if (this._document.pointerLockElement !== canvas) this._clearKeys();
    };
    this._onClick = async () => {
      canvas.focus();
      if (this._document.pointerLockElement === canvas) return;
      try {
        await canvas.requestPointerLock?.();
      } catch {
        // Click-and-drag mouse look still works if pointer lock is unavailable.
      }
    };

    canvas.addEventListener("keydown", this._onKeyDown);
    canvas.addEventListener("blur", this._clearKeys);
    canvas.addEventListener("click", this._onClick);
    this._window.addEventListener("keyup", this._onKeyUp);
    this._window.addEventListener("blur", this._clearKeys);
    this._document.addEventListener("pointerlockchange", this._onPointerLockChange);
    this._disposeObserver = scene.onDisposeObservable.addOnce(() => this.dispose());
  }

  get position() {
    return this.camera.position;
  }

  // Call once per frame with elapsed time in seconds.
  update(deltaSeconds) {
    if (this._disposed) return;

    const forward = Number(this._keys.has("KeyW")) - Number(this._keys.has("KeyS"));
    const right = Number(this._keys.has("KeyD")) - Number(this._keys.has("KeyA"));
    const up = Number(this._keys.has("Space")) -
      Number(this._keys.has("ControlLeft") || this._keys.has("ControlRight"));

    this.camera.getDirectionToRef(Axis.Z, this._forward);
    this.camera.getDirectionToRef(Axis.X, this._right);
    this._movement.copyFrom(this._forward).scaleInPlace(forward);
    this._movement.addInPlace(this._right.scaleInPlace(right));
    this._movement.y += up;

    if (this._movement.lengthSquared() === 0) return;

    const sprinting = this._keys.has("ShiftLeft") || this._keys.has("ShiftRight");
    const speed = this.speed * (sprinting ? this.sprintMultiplier : 1);
    // Normalize diagonals and cap long frames to avoid jumps after switching tabs.
    this._movement.normalize().scaleInPlace(speed * Math.min(Math.max(deltaSeconds, 0), 0.1));
    this.position.addInPlace(this._movement);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._clearKeys();
    this.canvas.removeEventListener("keydown", this._onKeyDown);
    this.canvas.removeEventListener("blur", this._clearKeys);
    this.canvas.removeEventListener("click", this._onClick);
    this._window.removeEventListener("keyup", this._onKeyUp);
    this._window.removeEventListener("blur", this._clearKeys);
    this._document.removeEventListener("pointerlockchange", this._onPointerLockChange);
    if (this._document.pointerLockElement === this.canvas) {
      this._document.exitPointerLock();
    }
    this.camera.getScene().onDisposeObservable.remove(this._disposeObserver);
    this.camera.dispose();
  }
}
