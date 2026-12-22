const API_BASE = 'https://www.leedaw.com:9130/srv/';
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
  carModel: 'fgc_car_model',
  bindings: (id) => 'fgc_bindings_' + id,
  primaryLock: (id) => 'fgc_primary_lock_' + id,
  centerActive: (id) => 'fgc_center_active_' + id,
  lockPowerCut: (id) => 'fgc_lock_power_cut_' + id,
  vehiclePower: (id) => 'fgc_vehicle_power_' + id
};

const CAR_MODELS = [
  { id: 'cs55', name: '长安CS55', file: '/assets/cars/car-white.png' },
  { id: 'lingdong', name: '现代领动', file: '/assets/cars/car-lingdong.png' },
  { id: 'teana', name: '日产天籁', file: '/assets/cars/car-teana.png' }
];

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
  API_BASE, SHOP_ID, DEFAULT_SID, CLIENT_ID, CLIENT_SECRET,
  MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD,
  WINDOW_UP, WINDOW_DOWN,
  FUNCTION_UNLOCK, FUNCTION_LOCK, FUNCTION_TRUNK, FUNCTION_MULTI,
  FUNCTION_AIRCON, FLOW_START, FLOW_STOP, FUNCTION_WASH,
  WASH_BINDING_SLOT,
  PRIMARY_LOCK_SELECTION_NONE, PRIMARY_LOCK_SELECTION_UNLOCK, PRIMARY_LOCK_SELECTION_LOCK,
  KEY_POWER_CHANNEL_TYPE, HOME_BUTTON_LONG_PRESS_MS,
  FUNCTION_NAME_KEYS, DEFAULT_CHANNEL_TITLES, STORAGE, CAR_MODELS, ICONS
};
