/** Shows a glTF model that can be turned and zoomed. A box of the right size stands in when the model cannot be had. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function showModel(box: HTMLElement, source: string, size: [number, number, number], told: (note: string, real: boolean) => void): () => void {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
    box.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3, 5, 4); scene.add(sun);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false; controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.autoRotateSpeed = 1.2;
    controls.addEventListener('start', () => { controls.autoRotate = false; });
    let over = false, frame = 0;
    const put = (thing: THREE.Object3D) => {
        const bounds = new THREE.Box3().setFromObject(thing), span = bounds.getSize(new THREE.Vector3()), most = Math.max(span.x, span.y, span.z) || 1;
        const holder = new THREE.Group();
        thing.position.sub(bounds.getCenter(new THREE.Vector3())); holder.add(thing); holder.scale.setScalar(1 / most); scene.add(holder);
    };
    const stand = (note: string) => {
        const [w, h, d] = size.map(n => n || 0), most = Math.max(w, h, d) || 1;
        const sides = w && h && d ? [w, h, d] : [most, most, most];
        const cube = new THREE.Mesh(new THREE.BoxGeometry(...sides as [number, number, number]), new THREE.MeshStandardMaterial({ color: 0x9fb4d0, roughness: 0.7 }));
        cube.add(new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), new THREE.LineBasicMaterial({ color: 0x33507a })));
        put(cube); told(note, false);
    };
    if (/^(https:|http:|blob:|data:)/i.test(source)) new GLTFLoader().load(source, gltf => { if (!over) { put(gltf.scene); told('', true); } }, undefined, () => { if (!over) stand('The model could not be loaded, so a box stands in for it.'); });
    else stand('There is no model to show yet, so a box stands in for it.');
    camera.position.set(1.1, 0.8, 1.5); controls.update();
    const draw = () => {
        frame = requestAnimationFrame(draw);
        const w = box.offsetWidth, h = box.offsetHeight;
        if (!w || !h) return;
        const at = renderer.getSize(new THREE.Vector2());
        if (at.x !== w || at.y !== h) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
        controls.update(); renderer.render(scene, camera);
    };
    draw();
    return () => { over = true; cancelAnimationFrame(frame); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
}
