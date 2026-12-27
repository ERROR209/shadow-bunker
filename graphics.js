const BunkerFX = {
  makeConcreteTextures(baseHex = '#2a313b', stainHex = '#090d12', seed = 1) {
    const size = 256;
    const cCan = document.createElement('canvas'), bCan = document.createElement('canvas'), rCan = document.createElement('canvas');
    cCan.width = bCan.width = rCan.width = size;
    cCan.height = bCan.height = rCan.height = size;
    const cCtx = cCan.getContext('2d'), bCtx = bCan.getContext('2d'), rCtx = rCan.getContext('2d');
    let s = seed * 9301 + 49297;
    const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;

    cCtx.fillStyle = baseHex; cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#b8b8b8'; rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3200; i++) {
      const x = rand() * size, y = rand() * size, r = 0.8 + rand() * 2.6, dark = rand() > 0.45;
      cCtx.fillStyle = dark ? stainHex : 'rgba(255,255,255,0.09)';
      cCtx.globalAlpha = 0.1 + rand() * 0.25; cCtx.fillRect(x, y, r, r);
      const bv = dark ? 60 : 195;
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`; bCtx.globalAlpha = 0.2; bCtx.fillRect(x, y, r, r);
    }

    // Panel grid + rivets
    cCtx.globalAlpha = 0.55; cCtx.strokeStyle = '#070a0f'; cCtx.lineWidth = 3;
    bCtx.globalAlpha = 0.8; bCtx.strokeStyle = '#181818'; bCtx.lineWidth = 3;
    for (let g = 0; g <= size; g += 128) {
      cCtx.beginPath(); cCtx.moveTo(0, g); cCtx.lineTo(size, g); cCtx.moveTo(g, 0); cCtx.lineTo(g, size); cCtx.stroke();
      bCtx.beginPath(); bCtx.moveTo(0, g); bCtx.lineTo(size, g); bCtx.moveTo(g, 0); bCtx.lineTo(g, size); bCtx.stroke();
    }
    cCtx.fillStyle = '#64748b'; cCtx.globalAlpha = 0.7;
    for (let x = 14; x < size; x += 128) {
      for (let y = 14; y < size; y += 128) {
        cCtx.beginPath(); cCtx.arc(x, y, 2.5, 0, Math.PI * 2); cCtx.fill();
        cCtx.beginPath(); cCtx.arc(x + 100, y, 2.5, 0, Math.PI * 2); cCtx.fill();
      }
    }

    const prep = (can, isColor) => {
      const t = new THREE.CanvasTexture(can);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 3);
      if (isColor && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: prep(cCan, true), bumpMap: prep(bCan, false), roughnessMap: prep(rCan, false) };
  },
  makePBRMaterial(opts = {}) {
    const tex = this.makeConcreteTextures(opts.baseHex || '#2a313b', opts.stainHex || '#090d12', opts.seed || 1);
    return new THREE.MeshStandardMaterial({
      color: opts.color || 0xffffff,
      map: tex.map, bumpMap: tex.bumpMap, bumpScale: opts.bumpScale ?? 0.14,
      roughnessMap: tex.roughnessMap, roughness: opts.roughness ?? 0.65, metalness: opts.metalness ?? 0.42,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0
    });
  },
  attachFlashlightCone(parentGroup, opts = {}) {
    const length = opts.length || 14, radius = opts.radius || 3.1;
    const geo = new THREE.ConeGeometry(radius, length, 24, 1, true);
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -length / 2);
    const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: opts.color || 0xbae6fd, transparent: true, opacity: opts.opacity ?? 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    }));
    cone.position.set(0, opts.y ?? -0.15, -(opts.offsetZ ?? 0.5));
    parentGroup.add(cone);
    return cone;
  },
  createDustParticles(scene, count = 420, bounds = 36) {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * bounds * 2;
      positions[i * 3 + 1] = 0.3 + Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * bounds * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xe2e8f0, size: 0.16, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    scene.add(points);
    return {
      points,
      update(time, boundsVal = bounds) {
        const arr = geo.attributes.position.array;
        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          arr[idx + 1] += Math.sin(time * 1.1 + i) * 0.004;
          arr[idx] += Math.cos(time * 0.5 + i) * 0.003;
          if (arr[idx + 1] > 6.5) arr[idx + 1] = 0.3;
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
      dummy.scale.set(typeof s === 'object' ? (s.x ?? 1) : s, typeof s === 'object' ? (s.y ?? 1) : s, typeof s === 'object' ? (s.z ?? 1) : s);
      dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true; scene.add(inst); return inst;
  },
  addGlowBeacon(mesh, hexColor = 0x38bdf8, intensity = 1.8) {
    if (!mesh || !mesh.material) return;
    mesh.material.emissive = new THREE.Color(hexColor); mesh.material.emissiveIntensity = intensity;
  }
};
window.BunkerFX = BunkerFX;
