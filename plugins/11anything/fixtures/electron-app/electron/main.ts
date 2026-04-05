import { BrowserWindow } from "electron";

let mainWindow: BrowserWindow;

export function createWindow() {
  mainWindow = new BrowserWindow({});
  return mainWindow;
}
