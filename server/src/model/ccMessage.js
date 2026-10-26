import TrainDescriberMessage from './trainDescriberMessage.js';

export default class CcMessage extends TrainDescriberMessage {
  /**
   * @param {string} simId
   * @param {{CC_MSG: any}} msg
   */
  constructor(simId, msg) {
    super(simId, msg.CC_MSG);
  }
}