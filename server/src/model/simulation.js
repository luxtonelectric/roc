// @ts-check
import ClockData from "./clockData.js";
import Panel from "./panel.js";

export default class Simulation {
  id;
  /** @type {Panel[]} */
  panels = [];

  berths = {};

  signals = {};

  /** @type {boolean} */
  enabled = true;
  /** @type {boolean} */
  connectionsOpen = true;
  /** @type {string} */
  name = "";
  /** @type {{channel: string; host: string; port: number; interfaceGateway: { connected: boolean; enabled: boolean; }}} */
  config = {
    channel: "",
    host: "",
    port: 0,
    interfaceGateway: {
      connected: false,
      enabled: false
    }
  };

  /** @type {Map<string, string>} */
  locationToPanelMap = new Map();

  /** @type {ClockData} */
  time = new ClockData();

  /**
   * @param {string} simId
   * @param {*} simData 
   * @returns {Simulation} 
   */
  static fromSimData(simId, simData) {
    const sim = new Simulation();
    sim.id = simId;
    sim.name = simData.name;
    simData.panels.forEach(panelData => {
      sim.panels.push(Panel.fromSimData(panelData));
      for (const loc of panelData.reportingLocations ?? []) {
        sim.locationToPanelMap.set(loc, panelData.id)
      }
    });
    sim.berths = simData.berths;
    sim.signals = simData.signals;
    
    return sim;
  }

  /**
   * 
   * @param {string} panelId 
   * @returns {Panel} 
   */
  getPanel(panelId) {
    return this.panels.find((p) => {return p.id === panelId});
  }

  /**
   * 
   * @param {string} location
   * @returns {string|undefined}
   */
  getPanelByLocation(location) {
    // Prefer the reporting-location -> panel map built during fromSimData
    let panelId = this.locationToPanelMap.get(location);
    // Fall back to signal/berth metadata, which stores the panel under `panel`
    if (!panelId) {
      panelId = this.signals?.[location]?.panel || this.berths?.[location]?.panel;
    }
    console.log(chalk.yellowBright(`Found panel ${panelId} for location ${location} in sim ${this.id}`));
    return panelId;
  }
}