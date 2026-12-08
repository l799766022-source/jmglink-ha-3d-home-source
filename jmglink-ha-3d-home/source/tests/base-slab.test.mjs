import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import { ProjectStore } from "../apps/server/src/projects/ProjectStore.js";

test("per-floor slab visibility survives save, reload, copy and backup restore", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "ha3d-base-slab-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = await ProjectStore.create(dir);
  const project = structuredClone(store.getProject());
  const original = structuredClone(project.floors[0]);
  project.floors[0].showBaseSlab = false;
  project.floors.push({ ...structuredClone(original), id: "second-floor", level: 2 });
  await store.saveProject(project);
  const reopened = await ProjectStore.create(dir);
  const copy = await reopened.createProject({ sourceProjectId: project.id });
  await reopened.replaceAll([JSON.parse(JSON.stringify(copy))], copy.id);
  const restored = (await ProjectStore.create(dir)).getProject();
  const { showBaseSlab, ...floor } = restored.floors[0];
  assert.equal(showBaseSlab, false);
  assert.deepEqual(floor, original);
  assert.equal(restored.floors[1].showBaseSlab, undefined);
  restored.floors[0].showBaseSlab = true;
  await reopened.saveProject(restored);
  assert.notEqual((await ProjectStore.create(dir)).getProject().floors[0].showBaseSlab, false);
});

test("actual floor renderer hides slab and edge while preserving model, rooms and roof", () => {
  const source = readFileSync(new URL("../apps/web/src/app/scene.js", import.meta.url), "utf8");
  const renderSource = source.slice(source.indexOf("function fi({"), source.indexOf("function pi({"));
  const jsx = (type, props, key) => ({ type, props, key });
  const context = {
    t: { jsx, jsxs: jsx },
    L: { useContext: () => ({}), useRef: () => ({ current: null }), useEffect: () => {} },
    HomeStyleOverrides: {}, Ie: fn => fn({ entities: {}, connection: { connected: true } }),
    tt: () => ({ invalidate() {} }), re() {}, Pn: () => false,
    isVirtualWall: wall => wall.virtual === true,
    resolveFloorVerticalElevations: () => new Map(),
    FloorLightOcclusion: "occlusion", hi: "slab", ui: "edge", ShadowOnlyRoof: "roof",
    Rn: "room", ci: "model", Gn: () => ({ modeMatches: 0, alerts: 0, active: 0 }),
    En: () => ({ active: 0 }), Cn: () => false,
  };
  vm.createContext(context);
  vm.runInContext(renderSource + "\nthis.render = fi;", context);
  const floor = {
    id: "first-floor", height: 2.8, walls: [], openings: [], devices: [],
    rooms: [{ id: "room", polygon: [[0,0], [1,0], [1,1]] }],
    furniture: [{ id: "imported-building" }],
  };
  const types = (showBaseSlab, walkthrough = false) => {
    const root = context.render({ floor: { ...floor, showBaseSlab }, entities: {}, presentation: true, walkthrough });
    return Array.from(root.props.children.props.children.flat(Infinity).filter(Boolean), node => node.type);
  };
  assert.deepEqual(types(undefined), ["slab", "edge", "roof", "group", "model"]);
  assert.deepEqual(types(false), ["roof", "group", "model"]);
  assert.deepEqual(types(true), types(undefined));
  assert.deepEqual(types(false, true), ["roof", "group", "model"]);
});
