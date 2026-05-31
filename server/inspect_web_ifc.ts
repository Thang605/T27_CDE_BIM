import * as WebIFC from 'web-ifc';

const ifcAPI = new WebIFC.IfcAPI();
console.log('IfcAPI properties:');
const props = Object.getOwnPropertyNames(Object.getPrototypeOf(ifcAPI));
console.log(props.sort().join('\n'));
