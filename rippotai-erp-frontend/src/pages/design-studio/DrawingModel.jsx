import { useEffect, useRef, useState } from 'react';
import { Box3, DirectionalLight, HemisphereLight, LoadingManager, PerspectiveCamera, Scene, Sphere, TextureLoader, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EmptyState } from '@/components/inos';

export default function DrawingModel({ bytes, title }) {
  const viewport = useRef(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const container = viewport.current;
    let cancelled = false;
    let renderer;
    let controls;
    let observer;
    const scene = new Scene();

    async function load() {
      try {
        const data = await bytes.arrayBuffer();
        if (cancelled) return;
        if (data.byteLength < 20 || new DataView(data).getUint32(0, true) !== 0x46546c67) {
          throw new Error('Invalid GLB');
        }
        const manager = new LoadingManager();
        manager.setURLModifier((url) => {
          if (url.startsWith('blob:') || url.startsWith('data:')) return url;
          throw new Error('GLB assets must be embedded');
        });
        const loader = new GLTFLoader(manager);
        loader.register((parser) => {
          // Load embedded textures as images so the app's img-src policy applies.
          parser.textureLoader = new TextureLoader(manager);
          return { name: 'drawing-embedded-textures' };
        });
        const model = await loader.parseAsync(data, '');
        if (cancelled) {
          disposeModel(model.scene);
          return;
        }
        scene.add(model.scene);
        const bounds = new Box3().setFromObject(model.scene);
        if (bounds.isEmpty()) throw new Error('GLB has no geometry');
        const { center, radius } = bounds.getBoundingSphere(new Sphere());
        const size = radius || 1;
        model.scene.position.sub(center);
        scene.add(new HemisphereLight(0xffffff, 0x687080, 2));
        const light = new DirectionalLight(0xffffff, 2);
        light.position.set(3, 5, 4);
        scene.add(light);

        const camera = new PerspectiveCamera(45, 1, size / 1000, size * 100);
        const aspect = container.clientWidth / container.clientHeight || 1;
        camera.position.set(1, 0.75, 1).setLength(size * 3 / Math.min(1, aspect));
        renderer = new WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        container.append(renderer.domElement);
        controls = new OrbitControls(camera, renderer.domElement);
        controls.minDistance = size * 0.1;
        controls.maxDistance = size * 20;

        const draw = () => renderer.render(scene, camera);
        const resize = () => {
          const { clientWidth, clientHeight } = container;
          if (!clientWidth || !clientHeight) return;
          camera.aspect = clientWidth / clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(clientWidth, clientHeight);
          draw();
        };
        controls.addEventListener('change', draw);
        controls.update();
        observer = new ResizeObserver(resize);
        observer.observe(container);
        resize();
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    load();
    return () => {
      cancelled = true;
      observer?.disconnect();
      controls?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      disposeModel(scene);
    };
  }, [bytes]);

  return (
    <div className="ds-review">
      {status === 'loading' && <p role="status">Loading 3D model…</p>}
      {status === 'error' && <EmptyState title="3D preview unavailable" text="Open the downloaded file in a 3D viewer. In-app review supports self-contained GLB models." />}
      {status === 'ready' && <p className="ds-review-hint">Drag to orbit. Scroll or pinch to zoom.</p>}
      <div ref={viewport} className="ds-model-viewport" role="region" aria-label={title || '3D model'} hidden={status === 'error'} />
    </div>
  );
}

function disposeModel(model) {
  model.traverse((object) => {
    object.geometry?.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value?.isTexture) {
          value.image?.close?.();
          value.dispose();
        }
      }
      material.dispose();
    }
  });
}
