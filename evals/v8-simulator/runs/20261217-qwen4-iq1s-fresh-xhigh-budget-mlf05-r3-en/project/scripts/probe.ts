import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const result = await page.evaluate(() => {
    const d = (window as any).__v8debug;
    if (!d) return { error: 'no __v8debug hook found' };

    const meshes: Array<Record<string, unknown>> = [];
    let meshCount = 0;

    d.engineRoot.traverse((o: any) => {
      if (o.isMesh) {
        meshCount++;
        const mat = o.material;
        meshes.push({
          name: o.name || '(unnamed)',
          localPos: { x: o.position.x, y: o.position.y, z: o.position.z },
          scale: { x: o.scale.x, y: o.scale.y, z: o.scale.z },
          visible: o.visible,
          color: mat && mat.color ? '#' + mat.color.getHexString() : 'n/a',
          opacity: mat ? mat.opacity : 1,
          transparent: mat ? mat.transparent : false,
        });
      }
    });

    return {
      rendererCalls: d.renderer.info.render.calls,
      rendererTriangles: d.renderer.info.render.triangles,
      camPos: { x: d.camera.position.x, y: d.camera.position.y, z: d.camera.position.z },
      sceneBackground: d.scene.background && d.scene.background.isColor
        ? '#' + d.scene.background.getHexString()
        : 'n/a',
      meshCount,
      meshes,
    };
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
}

main().catch((err) => {
  console.error('Probe failed:', err);
  process.exit(1);
});