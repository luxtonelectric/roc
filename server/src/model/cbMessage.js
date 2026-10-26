import TrainDescriberMessage from './trainDescriberMessage.js';

export default class CbMessage extends TrainDescriberMessage {
  /**
   * @param {string} simId
   * @param {{CB_MSG: any}} msg
   */
  constructor(simId, msg) {
    super(simId, msg.CB_MSG);
  }
}