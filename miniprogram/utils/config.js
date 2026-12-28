const API_BASE = 'https://www.leedaw.com:9130/srv/';
const CLOUD_ENV = 'prod-d7g7phwjfcd59cc0f';
const CLOUD_SERVICE = 'express-o2n4-001';
const SHOP_ID = '3';
const DEFAULT_SID = '3';
const CLIENT_ID = 'client_2';
const CLIENT_SECRET = '123456';
const MQTT_URL = 'wss://www.leedaw.com:9830/mqtt';
const MQTT_USERNAME = 'iotuser';
const MQTT_PASSWORD = 'esp8266123!@#';

const WINDOW_UP = 1001;
const WINDOW_DOWN = 1002;
const FUNCTION_UNLOCK = 3001;
const FUNCTION_LOCK = 3002;
const FUNCTION_TRUNK = 3003;
const FUNCTION_MULTI = 3004;
const FUNCTION_AIRCON = 3005;
const FLOW_START = 3006;
const FLOW_STOP = 3007;
const FUNCTION_WASH = 3008;
const WASH_BINDING_SLOT = 7;
const PRIMARY_LOCK_SELECTION_NONE = -1;
const PRIMARY_LOCK_SELECTION_UNLOCK = 0;
const PRIMARY_LOCK_SELECTION_LOCK = 1;
const KEY_POWER_CHANNEL_TYPE = 2;
const HOME_BUTTON_LONG_PRESS_MS = 650;
const FUNCTION_NAME_KEYS = ['qidong', 'xihuo', 'open', 'close', 'back', 'duo', 'kong', 'xiche', 'open2', 'close2'];
const DEFAULT_CHANNEL_TITLES = ['开锁', '关锁', '升窗', '尾箱', '通电', '点火', '空调'];

const STORAGE = {
  token: 'fgc_token',
  deviceId: 'fgc_device_id',
  phone: 'fgc_phone',
  customCars: 'fgc_custom_cars',
  activeCar: 'fgc_active_car',
  bindings: (id) => 'fgc_bindings_' + id,
  primaryLock: (id) => 'fgc_primary_lock_' + id,
  centerActive: (id) => 'fgc_center_active_' + id,
  lockPowerCut: (id) => 'fgc_lock_power_cut_' + id,
  vehiclePower: (id) => 'fgc_vehicle_power_' + id
};

const PLACEHOLDER_CAR = {
  id: '__placeholder__',
  name: '长安CS55',
  file: '/assets/cars/car-cs55.png',
  width: 800,
  height: 433,
  placeholder: true
};

const CAR_PROMPT = '生成一辆xxxx车型的透明背景车模，前左 45° 视角，车头朝画面左侧，整车完整居中，前后车轮完整可见，车身宽度约占画面 90%，横版构图（约 1000×542）。珍珠白车漆，深色车窗，黑色轮胎，银色多辐轮毂，干净精致的半写实 3D 汽车渲染质感，柔和棚拍高光，边缘清晰。背景必须是纯透明 PNG。';

const ICONS = {
  unlock: '/assets/icons/unlock.png',
  lock: '/assets/icons/lock.png',
  window: '/assets/icons/window.png',
  windowDown: '/assets/icons/windowDown.png',
  trunk: '/assets/icons/trunk.png',
  power: '/assets/icons/power.png',
  aircon: '/assets/icons/aircon.png',
  wash: '/assets/icons/wash.png',
  multi: '/assets/icons/multi.png',
  battery: '/assets/icons/battery.png'
};

module.exports = {
  API_BASE, CLOUD_ENV, CLOUD_SERVICE, SHOP_ID, DEFAULT_SID, CLIENT_ID, CLIENT_SECRET,
  MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD,
  WINDOW_UP, WINDOW_DOWN,
  FUNCTION_UNLOCK, FUNCTION_LOCK, FUNCTION_TRUNK, FUNCTION_MULTI,
  FUNCTION_AIRCON, FLOW_START, FLOW_STOP, FUNCTION_WASH,
  WASH_BINDING_SLOT,
  PRIMARY_LOCK_SELECTION_NONE, PRIMARY_LOCK_SELECTION_UNLOCK, PRIMARY_LOCK_SELECTION_LOCK,
  KEY_POWER_CHANNEL_TYPE, HOME_BUTTON_LONG_PRESS_MS,
  FUNCTION_NAME_KEYS, DEFAULT_CHANNEL_TITLES, STORAGE, PLACEHOLDER_CAR, CAR_PROMPT, ICONS
};
