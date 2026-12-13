import * as THREE from 'three';
import { CARS, BRANDS, getCar } from './cars.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCarMesh, updateCarFx } from './carModel.js';
import { state, savePrefs } from './state.js';

let renderer, scene, camera, currentGroup, currentBuilt, rafId;
const previewClock = new THREE.Clock();
let rotating = true;

function initPreview() {
  const canvas = document.getElementById('preview-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14182b);
  // studio reflections for the candy paint, chrome and carbon
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;

  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(3.6, 2.1, 4.2);
  camera.lookAt(0, 0.35, 0);

  const hemi = new THREE.HemisphereLight(0xccd8ff, 0x242b4a, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 3.0);
  key.position.set(4, 6, 3);
  key.castShadow = true;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xaebfff, 1.1);
  fill.position.set(-3, 2.5, 2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x2fa3ff, 1.6);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4, 48),
    new THREE.MeshStandardMaterial({ color: 0x1a1f33, roughness: 0.35, metalness: 0.3 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  resizePreview();
  window.addEventListener('resize', resizePreview);
  animatePreview();
}

function resizePreview() {
  const canvas = document.getElementById('preview-canvas');
  if (!canvas || !renderer) return;
  const w = canvas.clientWidth || 400;
  const h = canvas.clientHeight || 400;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function animatePreview() {
  rafId = requestAnimationFrame(animatePreview);
  if (currentGroup && rotating) currentGroup.rotation.y += 0.006;
  if (currentBuilt) {
    const t = previewClock.getElapsedTime();
    updateCarFx(currentBuilt, { boosting: false, flying: false, kick: 0, speed: 0, accel: 0, time: t, dt: 1 / 60 });
  }
  if (renderer && scene && camera) renderer.render(scene, camera);
}

export function showCar(carId) {
  const car = getCar(carId);
  const brandInfo = BRANDS[car.brand];
  if (currentGroup) {
    scene.remove(currentGroup);
  }
  const built = buildCarMesh(car, brandInfo, { team: 'blue' });
  currentBuilt = built;
  currentGroup = built.group;
  currentGroup.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial && !o.material.transparent) o.castShadow = true; });
  currentGroup.position.y = 0;
  scene.add(currentGroup);

  document.getElementById('car-brand').textContent = brandInfo.name;
  document.getElementById('car-model').textContent = car.model;

  const bars = document.getElementById('stat-bars');
  bars.innerHTML = '';
  const labels = { topSpeed: 'Speed', acceleration: 'Accel', handling: 'Handling', boost: 'Boost', armor: 'Armor' };
  for (const key of Object.keys(labels)) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const pct = (car.stats[key] / 10) * 100;
    row.innerHTML = `<span>${labels[key]}</span><div class="stat-track"><div class="stat-fill" style="width:${pct}%"></div></div>`;
    bars.appendChild(row);
  }
}

export function buildGarageList(onSelect) {
  const list = document.getElementById('garage-list');
  list.innerHTML = '';
  for (const brandKey of Object.keys(BRANDS)) {
    const label = document.createElement('div');
    label.className = 'garage-brand-label';
    label.textContent = BRANDS[brandKey].name;
    list.appendChild(label);
    for (const car of CARS.filter(c => c.brand === brandKey)) {
      const item = document.createElement('div');
      item.className = 'garage-item';
      item.dataset.carId = car.id;
      item.innerHTML = `<div>${car.model}<small>${labelForClass(car.chassisType)}</small></div>`;
      item.addEventListener('click', () => {
        document.querySelectorAll('.garage-item.active').forEach(el => el.classList.remove('active'));
        item.classList.add('active');
        state.selectedCarId = car.id;
        showCar(car.id);
        if (onSelect) onSelect(car.id);
      });
      list.appendChild(item);
    }
  }
  markActive(state.selectedCarId);
}

function markActive(carId) {
  document.querySelectorAll('.garage-item').forEach(el => {
    el.classList.toggle('active', el.dataset.carId === carId);
  });
}

function labelForClass(type) {
  const map = {
    proPulse: 'Wide-Body Coupe', monsterTruck: 'Monster Truck', buggy: 'Buggy', truggy: 'Truggy',
    shortCourse: 'Short Course', stadiumTruck: 'Stadium Truck',
    rockCrawler: 'Rock Crawler', drag: 'Drag', van: 'Monster Van',
  };
  return map[type] || type;
}

export function initGarageScreen() {
  if (!renderer) initPreview();
  buildGarageList();
  showCar(state.selectedCarId);
  markActive(state.selectedCarId);
  requestAnimationFrame(resizePreview);
}
