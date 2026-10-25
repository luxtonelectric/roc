export default class SgMessage {
  #simId;
  #areaId;
  #objId;
  #objType;
  #msgType;
  #time;

  // ulc / point
  #locked;
  #overlap;
  // track
  #clear;
  // signal
  #aspect;
  #bpull;
  #rset;
  #apprLock;
  #lp;
  #auto;
  #trts;
  #stackN;
  #stackX;
  // route
  #isSet;
  // flag
  #state;
  // crossing
  #lowerReminder;
  #raiseReminder;
  #clearReminder;
  #autoReminder;
  #autoLower;
  #requestLower;
  #requestRaise;
  #blocked;
  // point
  #dn;
  #dr;
  #cn;
  #cr;
  #kn;
  #kr;
  // ahb
  #userState;
  #telMessage;
  #reminder;
  #failed;
  #failedAck;

  /**
   * @param {string} simId
   * @param {{SG_MSG: any}} msg
   */
  constructor(simId, msg) {
    const m = msg.SG_MSG;
    this.#simId = simId;
    this.#areaId = m.area_id;
    this.#objId = m.obj_id;
    this.#objType = m.obj_type;
    this.#msgType = m.msg_type;
    this.#time = m.time;

    this.#locked = m.locked;
    this.#overlap = m.overlap;
    this.#clear = m.clear;
    this.#aspect = m.aspect;
    this.#bpull = m.bpull;
    this.#rset = m.rset;
    this.#apprLock = m.appr_lock;
    this.#lp = m.lp;
    this.#auto = m.auto;
    this.#trts = m.trts;
    this.#stackN = m.stackN;
    this.#stackX = m.stackX;
    this.#isSet = m.is_set;
    this.#state = m.state;
    this.#lowerReminder = m.lower_reminder;
    this.#raiseReminder = m.raise_reminder;
    this.#clearReminder = m.clear_reminder;
    this.#autoReminder = m.auto_reminder;
    this.#autoLower = m.auto_lower;
    this.#requestLower = m.request_lower;
    this.#requestRaise = m.request_raise;
    this.#blocked = m.blocked;
    this.#dn = m.dn;
    this.#dr = m.dr;
    this.#cn = m.cn;
    this.#cr = m.cr;
    this.#kn = m.kn;
    this.#kr = m.kr;
    this.#userState = m.user_state;
    this.#telMessage = m.tel_message;
    this.#reminder = m.reminder;
    this.#failed = m.failed;
    this.#failedAck = m.failed_ack;
  }

  getSimId() { return this.#simId; }
  getAreaId() { return this.#areaId; }
  getObjId() { return this.#objId; }
  getObjType() { return this.#objType; }
  getMsgType() { return this.#msgType; }
  getTime() { return this.#time; }

  getLocked() { return this.#locked; }
  getOverlap() { return this.#overlap; }
  getClear() { return this.#clear; }
  getAspect() { return this.#aspect; }
  getBpull() { return this.#bpull; }
  getRset() { return this.#rset; }
  getApprLock() { return this.#apprLock; }
  getLp() { return this.#lp; }
  getAuto() { return this.#auto; }
  getTrts() { return this.#trts; }
  getStackN() { return this.#stackN; }
  getStackX() { return this.#stackX; }
  getIsSet() { return this.#isSet; }
  getState() { return this.#state; }
  getLowerReminder() { return this.#lowerReminder; }
  getRaiseReminder() { return this.#raiseReminder; }
  getClearReminder() { return this.#clearReminder; }
  getAutoReminder() { return this.#autoReminder; }
  getAutoLower() { return this.#autoLower; }
  getRequestLower() { return this.#requestLower; }
  getRequestRaise() { return this.#requestRaise; }
  getBlocked() { return this.#blocked; }
  getDn() { return this.#dn; }
  getDr() { return this.#dr; }
  getCn() { return this.#cn; }
  getCr() { return this.#cr; }
  getKn() { return this.#kn; }
  getKr() { return this.#kr; }
  getUserState() { return this.#userState; }
  getTelMessage() { return this.#telMessage; }
  getReminder() { return this.#reminder; }
  getFailed() { return this.#failed; }
  getFailedAck() { return this.#failedAck; }
}