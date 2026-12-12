import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CLASSROOMS } from '../data/academyData';
import { AvatarConfig, BuildingId, ClassroomId } from '../types/academy';
import { CharacterRig, createCharacterRig } from './characterBuilder';
import { BuildingPortal, buildAcademyWorld, WorldBuildResult } from './worldBuilder';

export interface CityEngineCallbacks {
  onNearbyBuildingChange: (portal: BuildingPortal | null) => void;
  onBuildingClick: (buildingId: BuildingId) => void;
  onDistrictChange: (districtName: string) => void;
}

export class CityEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private character: CharacterRig;
  private world: WorldBuildResult;
  private callbacks: CityEngineCallbacks;

  // Player physics & input state
  private playerPos = new THREE.Vector3(0, 0, 18);
  private playerYaw = 0;
  private moveSpeed = 13.5;
  private celebrationTimer = 0;

  private keys: Record<string, boolean> = {};
  private joystickVec = new THREE.Vector2(0, 0);

  // Camera orbit state around player
  private camYaw = 0;
  private camPitch = 0.48;
  private camDist = 17.5;
  private isDragging = false;
  private dragStart = new THREE.Vector2();
  private dragMoved = false;

  // Raycaster
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();

  // Pre-allocated math helpers (zero GC inside render loop)
  private _moveDir = new THREE.Vector3();
  private _camTarget = new THREE.Vector3();
  private _camDesiredPos = new THREE.Vector3();
  private _tempVec = new THREE.Vector3();

  private lastNearbyId: BuildingId | null = null;
  private lastDistrictName = '';

  constructor(
    container: HTMLElement,
    initialAvatar: AvatarConfig,
    studentClassroom: ClassroomId,
    callbacks: CityEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Detect software WebGL cleanly
    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // 3. Scene, Sky & Horizon Fog
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xbce3ff);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xbce3ff, 0.0068);

    // Mandatory studio environment reflection
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    // 4. Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.25, 280);

    // 5. Three-Point Warm/Cool Outdoor Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x86efac, 0.85);
    hemiLight.position.set(0, 60, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sunLight.position.set(42, 68, 36);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      const d = 62;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 175;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.45);
    rimLight.position.set(-40, 28, -45);
    this.scene.add(rimLight);

    // 6. Build City World & Player Character
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildAcademyWorld(this.scene, maxAnisotropy, studentClassroom);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.world.signRefreshers.forEach((redraw) => redraw());
      });
    }

    this.character = createCharacterRig(initialAvatar);
    // Start near central plaza facing the castle
    const spawn = CLASSROOMS[studentClassroom].spawnPos;
    this.playerPos.set(spawn[0] * 0.45, 0, spawn[1] * 0.45 + 10);
    this.character.root.position.copy(this.playerPos);
    this.scene.add(this.character.root);

    // Snap initial camera cleanly
    this.updateCamera(1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.dragMoved = false;
    this.dragStart.set(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.dragStart.x;
    const dy = e.clientY - this.dragStart.y;
    if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
    this.camYaw -= dx * 0.0065;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.2, 1.05);
    this.dragStart.set(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isDragging && !this.dragMoved) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.world.clickableMeshes, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.buildingId as BuildingId | undefined;
        if (bId) {
          this.callbacks.onBuildingClick(bId);
        }
      }
    }
    this.isDragging = false;
  };

  private onWheel = (e: WheelEvent) => {
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.012, 9, 34);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  public setJoystick(x: number, y: number) {
    this.joystickVec.set(x, y);
  }

  public updateAvatar(config: AvatarConfig) {
    this.character.updateAppearance(config);
  }

  public triggerCelebration() {
    this.celebrationTimer = 2.6;
  }

  public teleportTo(x: number, z: number) {
    this.playerPos.set(x, 0, z);
    this.character.root.position.copy(this.playerPos);
  }

  public resetCamera() {
    this.camYaw = 0;
    this.camPitch = 0.48;
    this.camDist = 17.5;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.updatePlayer(dt, elapsed);
      this.updateWorldActors(dt, elapsed);
      this.updateCamera(dt);
      this.checkProximity();

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = requestAnimationFrame(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private updatePlayer(dt: number, elapsed: number) {
    if (this.celebrationTimer > 0) {
      this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);
    }

    let inputX = this.joystickVec.x;
    let inputZ = this.joystickVec.y;

    if (this.keys['KeyW'] || this.keys['ArrowUp']) inputZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) inputZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) inputX += 1;

    const len = Math.hypot(inputX, inputZ);
    const isMoving = len > 0.08;

    if (isMoving) {
      const nx = inputX / Math.max(len, 1);
      const nz = inputZ / Math.max(len, 1);

      // Rotate input relative to camera yaw
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      this._moveDir.set(nx * cos + nz * sin, 0, -nx * sin + nz * cos).normalize();

      const step = this.moveSpeed * Math.min(len, 1) * dt;
      const nextX = this.playerPos.x + this._moveDir.x * step;
      const nextZ = this.playerPos.z + this._moveDir.z * step;

      this.playerPos.x = nextX;
      this.playerPos.z = nextZ;

      // Resolve collisions with buildings & obstacles
      for (const col of this.world.colliders) {
        const dx = this.playerPos.x - col.x;
        const dz = this.playerPos.z - col.z;
        const dist = Math.hypot(dx, dz);
        const minDist = col.radius + 0.7;
        if (dist < minDist && dist > 0.001) {
          this.playerPos.x = col.x + (dx / dist) * minDist;
          this.playerPos.z = col.z + (dz / dist) * minDist;
        }
      }

      // Clamp to outer city boundary
      const maxR = 66;
      const r = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (r > maxR) {
        this.playerPos.x = (this.playerPos.x / r) * maxR;
        this.playerPos.z = (this.playerPos.z / r) * maxR;
      }

      // Smoothly turn character toward movement direction (character faces -Z locally)
      const targetYaw = Math.atan2(-this._moveDir.x, -this._moveDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    }

    this.character.root.position.copy(this.playerPos);
    this.character.root.rotation.y = this.playerYaw;
    this.character.animate(dt, elapsed, isMoving, this.celebrationTimer > 0);
  }

  private updateWorldActors(dt: number, elapsed: number) {
    const {
      trainCars,
      steamPuffs,
      butterflies,
      fishList,
      turtles,
      pinwheels,
      floatingOrnaments,
      fountainDrops,
      portalRings,
    } = this.world.actors;

    // 1. Animated Train moving along circular railway (radius = 46)
    const trackRadius = 46;
    const trainSpeed = 0.24;
    const baseAngle = elapsed * trainSpeed;
    trainCars.forEach((car, idx) => {
      const a = baseAngle - idx * 0.115;
      car.position.set(Math.cos(a) * trackRadius, 0.18, Math.sin(a) * trackRadius);
      car.rotation.y = -a;
    });

    // Train steam puffs
    steamPuffs.forEach((puff) => {
      const cycle = (elapsed * 0.9 + puff.userData.offset) % 1;
      puff.position.set(0, 3.1 + cycle * 2.2, 1.3 - cycle * 1.4);
      const sc = 0.5 + cycle * 1.1;
      puff.scale.setScalar(sc);
      (puff.material as THREE.MeshStandardMaterial).opacity = (1 - cycle) * 0.7;
    });

    // 2. Butterflies in Honey District
    butterflies.forEach((b) => {
      const ph = b.userData.phase + elapsed * 2.2;
      const base = b.userData.basePos as THREE.Vector3;
      b.position.set(
        base.x + Math.cos(ph * 0.7) * 1.6,
        base.y + Math.sin(ph * 1.8) * 0.45,
        base.z + Math.sin(ph * 0.7) * 1.6
      );
      b.children[0].rotation.y = Math.sin(elapsed * 16) * 0.7;
      b.children[1].rotation.y = -Math.sin(elapsed * 16) * 0.7;
    });

    // 3. Swimming Fish & Sea Turtle in Ocean District
    fishList.forEach((f) => {
      const a = f.userData.phase + elapsed * 0.9;
      const rad = f.userData.orbitRadius;
      f.position.set(-38 + Math.cos(a) * rad, 0.55 + Math.sin(elapsed * 3 + a) * 0.15, -38 + Math.sin(a) * rad);
      f.rotation.y = -a - Math.PI / 2;
    });
    turtles.forEach((t) => {
      const a = elapsed * 0.35;
      t.position.set(-38 + Math.cos(a) * 4.5, 0.25, -38 + Math.sin(a) * 4.5);
      t.rotation.y = -a - Math.PI / 2;
    });

    // 4. Carousel & Floating Building Ornaments
    pinwheels.forEach((pw) => {
      pw.rotation.y += dt * 0.45;
    });
    floatingOrnaments.forEach((orn, idx) => {
      orn.rotation.y += dt * 1.1;
      orn.position.y += Math.sin(elapsed * 2 + idx) * 0.004;
    });

    // 5. Fountain water droplets
    fountainDrops.forEach((drop) => {
      const cyc = (elapsed * 1.2 + drop.userData.phase / (Math.PI * 2)) % 1;
      const a = drop.userData.angle;
      const r = cyc * 2.3;
      const h = 2.4 + Math.sin(cyc * Math.PI) * 1.5 - cyc * 1.9;
      drop.position.set(Math.cos(a) * r, Math.max(0.5, h), Math.sin(a) * r);
    });

    // 6. Portal rings subtle hover scale
    portalRings.forEach((ring, idx) => {
      const s = 1 + Math.sin(elapsed * 3 + idx) * 0.06;
      ring.scale.set(s, s, 1);
    });
  }

  private updateCamera(dt: number) {
    this._camTarget.set(this.playerPos.x, this.playerPos.y + 1.9, this.playerPos.z);

    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;

    this._camDesiredPos.set(
      this._camTarget.x + Math.sin(this.camYaw) * horizDist,
      this._camTarget.y + vertDist,
      this._camTarget.z + Math.cos(this.camYaw) * horizDist
    );

    const factor = dt >= 1 ? 1 : 1 - Math.exp(-8.5 * dt);
    this.camera.position.lerp(this._camDesiredPos, factor);
    this.camera.lookAt(this._camTarget);
  }

  private checkProximity() {
    let found: BuildingPortal | null = null;
    for (const p of this.world.portals) {
      const dist = this._tempVec.copy(this.playerPos).distanceTo(p.portalPos);
      if (dist <= p.portalRadius) {
        found = p;
        break;
      }
    }

    const nextId = found ? found.id : null;
    if (nextId !== this.lastNearbyId) {
      this.lastNearbyId = nextId;
      this.callbacks.onNearbyBuildingChange(found);
    }

    // Determine current district name
    let district = 'الساحة المركزية';
    const x = this.playerPos.x;
    const z = this.playerPos.z;
    if (Math.hypot(x, z) > 22) {
      if (x >= 0 && z < 0) district = 'حي العسل';
      else if (x < 0 && z < 0) district = 'حي المحيط';
      else if (x < 0 && z >= 0) district = 'مملكة المرح';
      else district = 'حي القطار';
    }
    if (district !== this.lastDistrictName) {
      this.lastDistrictName = district;
      this.callbacks.onDistrictChange(district);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('wheel', this.onWheel);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
