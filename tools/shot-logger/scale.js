// Optional BOOKOO Themis Mini support for the hosted shot logger.
// Loaded only by the GitHub Pages build. The "Scale" box stays hidden unless the
// browser has Web Bluetooth (Bluefy on iPhone). Safari never shows it.
//
// Dose: tap "Use as dose" while the scale is in weight mode.
// Yield and time: the scale in auto mode. When the shot ends, the page fills the
// Yield and Time fields. It never submits. Check the values, then add the shot.
//
// The Mini's Bluetooth protocol has no command to change its mode, and its
// packets do not report the mode. So the page only prompts for the mode change.
// The step line is guidance. Shot detection does not depend on it.

const $ = (id) => document.getElementById(id);
const box = $('scaleBox');

if (box && navigator.bluetooth) {
  box.hidden = false;
  init();
}

async function init() {
  const status = (text) => { $('scaleStatus').textContent = text; };
  const STEP = {
    dose: 'Step 1 of 2, dose: set the scale to weight mode, weigh the beans, tap Use as dose.',
    shot: 'Step 2 of 2, shot: set the scale to auto mode, place the cup, pull the shot.',
    running: 'Shot running. Keep the cup on the scale until it stops.',
  };
  const step = (name) => { $('scaleStep').textContent = name ? STEP[name] : ''; };
  const describe = (e) => (e && (e.message || e.name)) || String(e);

  let P;
  try {
    const ver = new URL(import.meta.url).searchParams.get('v') || '';
    P = await import(`./scale-protocol.js?v=${ver}`);
  } catch (e) {
    status(`Scale code failed to load: ${describe(e)}`);
    $('scaleConnect').disabled = true;
    return;
  }

  const detector = new P.ShotDetector();
  let device = null;
  let weight = null;

  // Set a field and tell the page, as if the user typed it.
  function setField(id, value) {
    const el = $(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function onShotEnd(e) {
    // Correcting an old shot: never overwrite its fields.
    if (!$('editing').hidden) {
      status('Shot ended while editing a past shot. Fields not filled.');
      return;
    }
    // Yield choice is open: e.weight is the settled weight after drips,
    // e.weightAtStop is the weight when the timer stopped. Both are shown.
    setField('yieldG', e.weight.toFixed(1));
    setField('timeS', e.seconds.toFixed(1));
    status(`Shot: ${e.weight.toFixed(1)} g settled (${e.weightAtStop.toFixed(1)} g at stop) in ${e.seconds.toFixed(1)} s. Check, then add the shot.`);
    step('dose'); // next shot starts with the dose again
  }

  function onPacket(event) {
    const dv = event.target.value;
    const bytes = new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
    const p = P.parseWeightPacket(bytes);
    if (!p || !p.checksumOk) return;
    weight = p.weight;
    $('scaleWeight').textContent = p.weight.toFixed(1);
    const e = detector.push(p, performance.now());
    if (e && e.type === 'start') step('running');
    if (e && e.type === 'end') onShotEnd(e);
  }

  function onDisconnected() {
    $('scaleLive').hidden = true;
    $('scaleConnect').textContent = 'Connect scale';
    weight = null;
    step(null);
    status('Scale disconnected.');
  }

  $('scaleConnect').onclick = async () => {
    if (device && device.gatt.connected) {
      device.gatt.disconnect();
      return;
    }
    try {
      status('Choose the scale...');
      device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [P.SERVICE_UUID_128],
      });
      device.addEventListener('gattserverdisconnected', onDisconnected);
      status('Connecting...');
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(P.SERVICE_UUID_128);
      const weightChar = await service.getCharacteristic(P.WEIGHT_CHAR_UUID_128);
      weightChar.addEventListener('characteristicvaluechanged', onPacket);
      await weightChar.startNotifications();
      detector.reset();
      $('scaleLive').hidden = false;
      $('scaleConnect').textContent = 'Disconnect scale';
      status('Connected.');
      step('dose');
    } catch (e) {
      status(`Scale error: ${describe(e)}`);
    }
  };

  $('useDose').onclick = () => {
    if (weight === null || weight <= 0) {
      status('No weight to use. Put the beans on the scale.');
      return;
    }
    setField('doseG', weight.toFixed(1));
    status(`Dose set to ${weight.toFixed(1)} g.`);
    step('shot');
  };
}
