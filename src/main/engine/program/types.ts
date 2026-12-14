export interface InspectedProgram {
  name: string;
  path: string;
  sha256: string;
}

export interface Program extends InspectedProgram {
  id: string;
}
