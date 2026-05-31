import fs from 'fs';
import * as WebIFC from 'web-ifc';

async function main() {
  const ifcAPI = new WebIFC.IfcAPI();
  await ifcAPI.Init();
  
  const ifcPath = 'C:\\Dropbox\\CDE-OpenBIM\\INPUT\\NGDDHL-T27-RS-DONGDA-M3-D-COR-0001-[A2][C01].ifc';
  const fileData = fs.readFileSync(ifcPath);
  
  const modelID = ifcAPI.OpenModel(new Uint8Array(fileData), {
    COORDINATE_TO_ORIGIN: false,
  });
  
  const maxID = ifcAPI.GetMaxExpressID(modelID);

  console.log('Searching for IfcRelDefinesByProperties...');
  for (let id = 1; id <= maxID; id++) {
    try {
      const type = ifcAPI.GetLineType(modelID, id);
      const typeName = ifcAPI.GetNameFromTypeCode(type);
      
      if (typeName === 'IfcRelDefinesByProperties') {
        const rel = ifcAPI.GetLine(modelID, id);
        console.log(`Rel #${id} keys:`, Object.keys(rel));
        console.log(`Rel #${id} full:`, JSON.stringify(rel, null, 2));
        break;
      }
    } catch (e) {}
  }
  
  ifcAPI.CloseModel(modelID);
}

main().catch(console.error);
