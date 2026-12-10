export async function loadDemo(mujoco, read) {
  const [metadata, xml, actor] = await Promise.all([
    read('config.json'), read('scene.xml'), read('actor.bin'),
  ]);
  const config = JSON.parse(new TextDecoder().decode(metadata));
  const { FS } = mujoco;
  const directory = '/bounce';
  FS.mkdir(directory);
  const files = [];
  const vfs = new mujoco.MjVFS();
  function write(name, bytes) {
    const path = `${directory}/${name}`;
    FS.writeFile(path, new Uint8Array(bytes), { canOwn: true });
    files.push(path);
  }
  try {
    // Use Emscripten's in-memory filesystem for bulk mesh data.
    for (let index = 0; index < config.meshes.length; index += 4) {
      const batch = config.meshes.slice(index, index + 4);
      const bytes = await Promise.all(batch.map((name) => read(`${name}.gzbin`, true)));
      batch.forEach((name, i) => write(name, bytes[i]));
    }
    write('scene.xml', xml);
    const model = mujoco.MjModel.from_xml_path(`${directory}/scene.xml`, vfs);
    return { model, config, weights: new Float32Array(actor) };
  } finally {
    vfs.delete();
    files.forEach((file) => FS.unlink(file));
    FS.rmdir(directory);
  }
}
