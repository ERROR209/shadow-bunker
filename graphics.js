const BunkerFX = {
  makeConcreteTextures(baseHex = '#232931', stainHex = '#0c1015', seed = 1) {
    const size = 256;
    const colorCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
    colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

    const cCtx = colorCanvas.getContext('2d');
    const bCtx = bumpCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');

    let s = seed * 9301 + 49297;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };

    cCtx.fillStyle = baseHex;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);

    // Grain & grit
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 2.2;
      const dark = rand() > 0.45;
      cCtx.fillStyle = dark ? stainHex : 'rgba(255,255,255,0.06)';
      cCtx.globalAlpha = 0.08 + rand() * 0.22;
      cCtx.fillRect(x, y, r, r);

      const bVal = dark ? 75 : 185;
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.globalAlpha = 0.15;
      bCtx.fillRect(x, y, r, r);
    }

    // Subtle damp patches (lower roughness = slight wet bunker shine)
    for (let i = 0; i < 14; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 18 + rand() * 42;
      const grad = rCtx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, 'rgba(60,60,60,0.55)');
      grad.addColorStop(1, 'rgba(200,200,200,0)');
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Panel seams / cracks
    cCtx.globalAlpha = 0.35;
    cCtx.strokeStyle = stainHex;
    cCtx.lineWidth = 2;
    bCtx.globalAlpha = 0.6;
    bCtx.strokeStyle = '#242424';
    bCtx.lineWidth = 2;
    for (let g = 0; g < size; g += 64) {
      cCtx.beginPath(); cCtx.moveTo(0, g); cCtx.lineTo(size, g); cCtx.stroke();
      bCtx.beginPath(); bCtx.moveTo(0, g); bCtx.lineTo(size, g); bCtx.stroke();
    }

    const prep = (canvas, isColor) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      if (isColor && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    return {
      map: prep(colorCanvas, true),
      bumpMap: prep(bumpCanvas, false),
      roughnessMap: prep(roughCanvas, false)
    };
  },

  makePBRMaterial(opts = {}) {
    const tex = this.makeConcreteTextures(
      opts.baseHex || '#242a32',
      opts.stainHex || '#0b0e13',
      opts.seed || 1
    );
    const mat = new THREE.MeshStandardMaterial({
      color: opts.color || 0xffffff,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: opts.bumpScale ?? 0.06,
      roughnessMap: tex.roughnessMap,
      roughness: opts.roughness ?? 0.85,
      metalness: opts.metalness ?? 0.25,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0
    });
    return mat;
  },

  attachFlashlightCone(parentGroup, opts = {}) {
    const length = opts.length || 9.5;
    const radius = opts.radius || 2.1;
    const geo = new THREE.ConeGeometry(radius, length, 18, 1, true);
    // Point cone forward along -Z
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -length / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: opts.color || 0xdbeafe,
      transparent: true,
      opacity: opts.opacity ?? 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const cone = new THREE.Mesh(geo, mat);
    cone.position.set(0, opts.y ?? 1.45, -(opts.offsetZ ?? 0.4));
    parentGroup.add(cone);
    return cone;
  },

  createDustParticles(scene, count = 260, bounds = 36) {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * bounds * 2;
      positions[i * 3 + 1] = 0.4 + Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * bounds * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.09,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const points = new THREE.Points(geo, mat);
    scene.add(points);

    return {
      points,
      update(time, boundsVal = bounds) {
        const arr = geo.attributes.position.array;
        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          arr[idx + 1] += Math.sin(time * 0.8 + i) * 0.0025;
          arr[idx] += Math.cos(time * 0.35 + i) * 0.0018;
          if (arr[idx + 1] > 6.2) arr[idx + 1] = 0.4;
          if (arr[idx] > boundsVal) arr[idx] = -boundsVal;
          if (arr[idx] < -boundsVal) arr[idx] = boundsVal;
        }
        geo.attributes.position.needsUpdate = true;
      }
    };
  },

  createInstancedProps(scene, transforms, opts = {}) {
    if (!transforms || !transforms.length) return null;
    const geo = opts.geometry || new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const mat = opts.material || this.makePBRMaterial({ baseHex: '#2f353d', seed: 7 });
    const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
    const dummy = new THREE.Object3D();

    transforms.forEach((t, i) => {
      dummy.position.set(t.x || 0, t.y || 0, t.z || 0);
      dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      const s = t.scale ?? 1;
      dummy.scale.set(
        typeof s === 'object' ? (s.x ?? 1) : s,
        typeof s === 'object' ? (s.y ?? 1) : s,
        typeof s === 'object' ? (s.z ?? 1) : s
      );
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });

    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
    return inst;
  },

  addGlowBeacon(mesh, hexColor = 0x38bdf8, intensity = 1.8) {
    if (!mesh || !mesh.material) return;
    mesh.material.emissive = new THREE.Color(hexColor);
    mesh.material.emissiveIntensity = intensity;
  }
};
window.BunkerFX = BunkerFX;
