const http = require("http");
const { randomUUID } = require("crypto");
const { WebSocketServer } = require("ws");

// Harita duvarları: [minX, minY, minZ, maxX, maxY, maxZ]. index.html'deki haritalardan üretildi; harita değişirse güncellenmeli
const WALLS = {"arena":[[-33,0,-33,33,5,-32],[-33,0,-32,-32,5,32],[-33,0,32,33,5,33],[32,0,-32,33,5,32],[-4,0,-1.1,4,3.2,1.1],[-1.8,3.2,-1,1.8,5,1],[4,0,21.5,19,4.2,22.5],[27,0,21.5,32,4.2,22.5],[10.5,0,6,13.5,4,17],[10.35,4,5.85,13.65,4.3,17.15],[5,0,7.8,8,2.6,10.2],[9.1,0,2.8,10.5,0,4.2],[16.7,0,10.5,19.3,2.6,16.5],[16.7,2.6,13.5,19.3,5,16.5],[22.5,0,9.4,25.5,0,10.6],[21.8,0,16.8,24.2,3,19.2],[27.7,0,13.2,29.3,0,14.8],[15,0,2.2,16.6,0,3.8],[26,0,4,32,2.2,4.35],[26,0,4.35,32,2.02,4.7],[26,0,4.7,32,1.83,5.05],[26,0,5.05,32,1.65,5.4],[26,0,5.4,32,1.47,5.75],[26,0,5.75,32,1.28,6.1],[26,0,6.1,32,1.1,6.45],[26,0,6.45,32,0.92,6.8],[26,0,6.8,32,0.73,7.15],[26,0,7.15,32,0.55,7.5],[26,0,7.5,32,0.37,7.85],[26,0,7.85,32,0.18,8.2],[26,2.2,1.8,26.4,3.3,4],[-19,0,21.5,-4,4.2,22.5],[-32,0,21.5,-27,4.2,22.5],[-13.5,0,6,-10.5,4,17],[-13.65,4,5.85,-10.35,4.3,17.15],[-8,0,7.8,-5,2.6,10.2],[-10.5,0,2.8,-9.1,0,4.2],[-19.3,0,10.5,-16.7,2.6,16.5],[-19.3,2.6,13.5,-16.7,5,16.5],[-25.5,0,9.4,-22.5,0,10.6],[-24.2,0,16.8,-21.8,3,19.2],[-29.3,0,13.2,-27.7,0,14.8],[-16.6,0,2.2,-15,0,3.8],[-32,0,4,-26,2.2,4.35],[-32,0,4.35,-26,2.02,4.7],[-32,0,4.7,-26,1.83,5.05],[-32,0,5.05,-26,1.65,5.4],[-32,0,5.4,-26,1.47,5.75],[-32,0,5.75,-26,1.28,6.1],[-32,0,6.1,-26,1.1,6.45],[-32,0,6.45,-26,0.92,6.8],[-32,0,6.8,-26,0.73,7.15],[-32,0,7.15,-26,0.55,7.5],[-32,0,7.5,-26,0.37,7.85],[-32,0,7.85,-26,0.18,8.2],[-26.4,2.2,1.8,-26,3.3,4],[4,0,-22.5,19,4.2,-21.5],[27,0,-22.5,32,4.2,-21.5],[10.5,0,-17,13.5,4,-6],[10.35,4,-17.15,13.65,4.3,-5.85],[5,0,-10.2,8,2.6,-7.8],[9.1,0,-4.2,10.5,0,-2.8],[16.7,0,-16.5,19.3,2.6,-10.5],[16.7,2.6,-16.5,19.3,5,-13.5],[22.5,0,-10.6,25.5,0,-9.4],[21.8,0,-19.2,24.2,3,-16.8],[27.7,0,-14.8,29.3,0,-13.2],[15,0,-3.8,16.6,0,-2.2],[26,0,-4.35,32,2.2,-4],[26,0,-4.7,32,2.02,-4.35],[26,0,-5.05,32,1.83,-4.7],[26,0,-5.4,32,1.65,-5.05],[26,0,-5.75,32,1.47,-5.4],[26,0,-6.1,32,1.28,-5.75],[26,0,-6.45,32,1.1,-6.1],[26,0,-6.8,32,0.92,-6.45],[26,0,-7.15,32,0.73,-6.8],[26,0,-7.5,32,0.55,-7.15],[26,0,-7.85,32,0.37,-7.5],[26,0,-8.2,32,0.18,-7.85],[26,2.2,-4,26.4,3.3,-1.8],[-19,0,-22.5,-4,4.2,-21.5],[-32,0,-22.5,-27,4.2,-21.5],[-13.5,0,-17,-10.5,4,-6],[-13.65,4,-17.15,-10.35,4.3,-5.85],[-8,0,-10.2,-5,2.6,-7.8],[-10.5,0,-4.2,-9.1,0,-2.8],[-19.3,0,-16.5,-16.7,2.6,-10.5],[-19.3,2.6,-16.5,-16.7,5,-13.5],[-25.5,0,-10.6,-22.5,0,-9.4],[-24.2,0,-19.2,-21.8,3,-16.8],[-29.3,0,-14.8,-27.7,0,-13.2],[-16.6,0,-3.8,-15,0,-2.2],[-32,0,-4.35,-26,2.2,-4],[-32,0,-4.7,-26,2.02,-4.35],[-32,0,-5.05,-26,1.83,-4.7],[-32,0,-5.4,-26,1.65,-5.05],[-32,0,-5.75,-26,1.47,-5.4],[-32,0,-6.1,-26,1.28,-5.75],[-32,0,-6.45,-26,1.1,-6.1],[-32,0,-6.8,-26,0.92,-6.45],[-32,0,-7.15,-26,0.73,-6.8],[-32,0,-7.5,-26,0.55,-7.15],[-32,0,-7.85,-26,0.37,-7.5],[-32,0,-8.2,-26,0.18,-7.85],[-26.4,2.2,-4,-26,3.3,-1.8],[-1.7,0,14.9,1.7,2.6,16.1],[26,0,-4,32,2.2,4],[29.8,2.2,-0.9,31.2,3.4,0.9],[19.2,0,-1.3,26,2.7,1.3],[21.5,2.7,-1.2,24.5,5,1.2],[-1.7,0,-16.1,1.7,2.6,-14.9],[-32,0,-4,-26,2.2,4],[-31.2,2.2,-0.9,-29.8,3.4,0.9],[-26,0,-1.3,-19.2,2.7,1.3],[-24.5,2.7,-1.2,-21.5,5,1.2],[31,0,11.5,32,1.3,12.5],[-32,0,11.5,-31,1.3,12.5],[31,0,-12.5,32,1.3,-11.5],[-32,0,-12.5,-31,1.3,-11.5],[31,0,12.5,32,1.3,13.5],[-32,0,12.5,-31,1.3,13.5],[31,0,-13.5,32,1.3,-12.5],[-32,0,-13.5,-31,1.3,-12.5],[31,0,25.5,32,1.3,26.5],[-32,0,25.5,-31,1.3,26.5],[31,0,-26.5,32,1.3,-25.5],[-32,0,-26.5,-31,1.3,-25.5],[17.5,0,31,18.5,1.3,32],[-18.5,0,31,-17.5,1.3,32],[17.5,0,-32,18.5,1.3,-31],[-18.5,0,-32,-17.5,1.3,-31],[4.3,0,31,5.3,1.3,32],[-5.3,0,31,-4.3,1.3,32],[4.3,0,-32,5.3,1.3,-31],[-5.3,0,-32,-4.3,1.3,-31],[-13.6,-0.25,-1.6,-10.4,0,1.6],[-13.45,0,-1.45,-10.55,-0.25,1.45],[-13.57,0,-1.57,-13.32,-0.25,-1.32],[-13.57,0,1.33,-13.32,-0.25,1.58],[-10.67,0,-1.57,-10.42,-0.25,-1.32],[-10.67,0,1.33,-10.42,-0.25,1.58],[-10.6,0,-1.6,-10.4,1.15,1.6],[-13.4,0,-1.6,-10.6,1.15,-1.4],[-13.6,0,-1.5,-13.4,1.15,-0.6],[-13.4,0,1.4,-10.6,1.15,1.6],[-13.6,0,0.6,-13.4,1.15,1.5],[10.4,-0.25,-1.6,13.6,0,1.6],[10.55,0,-1.45,13.45,-0.25,1.45],[10.43,0,-1.57,10.68,-0.25,-1.32],[10.43,0,1.33,10.68,-0.25,1.58],[13.33,0,-1.57,13.58,-0.25,-1.32],[13.33,0,1.33,13.58,-0.25,1.58],[10.4,0,-1.6,10.6,1.15,1.6],[10.6,0,-1.6,13.4,1.15,-1.4],[13.4,0,-1.5,13.6,1.15,-0.6],[10.6,0,1.4,13.4,1.15,1.6],[13.4,0,0.6,13.6,1.15,1.5]],"kasbah":[[-41,0,-41,41,5,-40],[-41,0,-40,-40,5,40],[-41,0,40,41,5,41],[40,0,-40,41,5,40],[-32,0,21.5,-28,4.5,22.5],[-20,0,21.5,-14,4.5,22.5],[-6,0,21.5,6,4.5,22.5],[14,0,21.5,20,4.5,22.5],[28,0,21.5,32,4.5,22.5],[-6,0,1.5,6,5,5],[-6,0,9.4,6,5,14],[-0.7,0,6.3,0.7,4.2,8.1],[-6,0,17,6,5,21.5],[-6,2.9,14,6,5,17],[-33,0,6,-32,4.8,13.5],[-33,0,16.5,-32,4.8,22],[-37.5,0,9.1,-33,3.6,9.9],[-40,0,14.6,-35.5,3.6,15.4],[32,0,6,33,4.8,13.5],[32,0,16.5,33,4.8,22],[33,0,9.1,37.5,3.6,9.9],[35.5,0,14.6,40,3.6,15.4],[-20,0,9,-14,4.8,21.5],[14,0,9,20,4.8,21.5],[28,0,9,32,4.8,13.5],[28,0,16.5,32,4.8,21.5],[28,2.9,13.5,33,4.8,16.5],[-32,0,9,-28,4.8,13.5],[-32,0,16.5,-28,4.8,21.5],[-33,2.9,13.5,-28,4.8,16.5],[-11,0,17.4,-6,3.6,18.2],[-14,0,10.4,-9,3.6,11.2],[6,0,17.4,11,3.6,18.2],[9,0,10.4,14,3.6,11.2],[-32,0,-22.5,-28,4.5,-21.5],[-20,0,-22.5,-14,4.5,-21.5],[-6,0,-22.5,6,4.5,-21.5],[14,0,-22.5,20,4.5,-21.5],[28,0,-22.5,32,4.5,-21.5],[-6,0,-5,6,5,-1.5],[-6,0,-14,6,5,-9.4],[-0.7,0,-8.1,0.7,4.2,-6.3],[-6,0,-21.5,6,5,-17],[-6,2.9,-17,6,5,-14],[-33,0,-13.5,-32,4.8,-6],[-33,0,-22,-32,4.8,-16.5],[-37.5,0,-9.9,-33,3.6,-9.1],[-40,0,-15.4,-35.5,3.6,-14.6],[32,0,-13.5,33,4.8,-6],[32,0,-22,33,4.8,-16.5],[33,0,-9.9,37.5,3.6,-9.1],[35.5,0,-15.4,40,3.6,-14.6],[-20,0,-21.5,-14,4.8,-9],[14,0,-21.5,20,4.8,-9],[28,0,-13.5,32,4.8,-9],[28,0,-21.5,32,4.8,-16.5],[28,2.9,-16.5,33,4.8,-13.5],[-32,0,-13.5,-28,4.8,-9],[-32,0,-21.5,-28,4.8,-16.5],[-33,2.9,-16.5,-28,4.8,-13.5],[-11,0,-18.2,-6,3.6,-17.4],[-14,0,-11.2,-9,3.6,-10.4],[6,0,-18.2,11,3.6,-17.4],[9,0,-11.2,14,3.6,-10.4],[-22.7,0,33.9,-22.4,4.4,38.9],[-22.4,0,33.9,-22.1,4.4,38.9],[-22.1,0,33.9,-21.8,4.4,38.9],[-21.8,0,33.9,-21.5,4.4,38.9],[-21.5,0,33.9,-21.2,4.4,38.9],[-21.2,0,33.9,-20.9,4.4,38.9],[-20.9,0,33.9,-20.6,4.4,38.9],[-20.6,0,33.9,-20.3,4.4,38.9],[-20.3,0,33.9,-20,4.4,38.9],[-20,0,33.9,-19.7,4.4,38.9],[-19.7,0,33.9,-19.4,4.4,38.9],[-19.4,0,33.9,-19.1,4.4,38.9],[-19.1,0,33.9,-18.8,4.4,38.9],[-18.8,0,33.9,-18.5,4.4,38.9],[-18.5,0,33.9,-18.2,4.4,38.9],[-18.2,0,33.9,-17.9,4.4,38.9],[-17.9,0,33.9,-17.6,4.4,38.9],[-17.6,0,33.9,-17.3,4.4,38.9],[-35.7,0,33.9,-35.42,4.4,38.9],[-35.42,0,33.9,-35.13,4.4,38.9],[-35.13,0,33.9,-34.85,4.4,38.9],[-34.85,0,33.9,-34.56,4.4,38.9],[-34.56,0,33.9,-34.28,4.4,38.9],[-34.28,0,33.9,-33.99,4.4,38.9],[-33.99,0,33.9,-33.71,4.4,38.9],[-33.71,0,33.9,-33.43,4.4,38.9],[-33.43,0,33.9,-33.14,4.4,38.9],[-33.14,0,33.9,-32.86,4.4,38.9],[-32.86,0,33.9,-32.57,4.4,38.9],[-32.57,0,33.9,-32.29,4.4,38.9],[-32.29,0,33.9,-32.01,4.4,38.9],[-32.01,0,33.9,-31.72,4.4,38.9],[-31.72,0,33.9,-31.44,4.4,38.9],[-31.44,0,33.9,-31.15,4.4,38.9],[-31.15,0,33.9,-30.87,4.4,38.9],[-30.87,0,33.9,-30.58,4.4,38.9],[-30.58,0,33.9,-30.3,4.4,38.9],[17.3,0,33.9,17.6,4.4,38.9],[17.6,0,33.9,17.9,4.4,38.9],[17.9,0,33.9,18.2,4.4,38.9],[18.2,0,33.9,18.5,4.4,38.9],[18.5,0,33.9,18.8,4.4,38.9],[18.8,0,33.9,19.1,4.4,38.9],[19.1,0,33.9,19.4,4.4,38.9],[19.4,0,33.9,19.7,4.4,38.9],[19.7,0,33.9,20,4.4,38.9],[20,0,33.9,20.3,4.4,38.9],[20.3,0,33.9,20.6,4.4,38.9],[20.6,0,33.9,20.9,4.4,38.9],[20.9,0,33.9,21.2,4.4,38.9],[21.2,0,33.9,21.5,4.4,38.9],[21.5,0,33.9,21.8,4.4,38.9],[21.8,0,33.9,22.1,4.4,38.9],[22.1,0,33.9,22.4,4.4,38.9],[22.4,0,33.9,22.7,4.4,38.9],[30.3,0,33.9,30.58,4.4,38.9],[30.58,0,33.9,30.87,4.4,38.9],[30.87,0,33.9,31.15,4.4,38.9],[31.15,0,33.9,31.44,4.4,38.9],[31.44,0,33.9,31.72,4.4,38.9],[31.72,0,33.9,32.01,4.4,38.9],[32.01,0,33.9,32.29,4.4,38.9],[32.29,0,33.9,32.57,4.4,38.9],[32.57,0,33.9,32.86,4.4,38.9],[32.86,0,33.9,33.14,4.4,38.9],[33.14,0,33.9,33.43,4.4,38.9],[33.43,0,33.9,33.71,4.4,38.9],[33.71,0,33.9,33.99,4.4,38.9],[33.99,0,33.9,34.28,4.4,38.9],[34.28,0,33.9,34.56,4.4,38.9],[34.56,0,33.9,34.85,4.4,38.9],[34.85,0,33.9,35.13,4.4,38.9],[35.13,0,33.9,35.42,4.4,38.9],[35.42,0,33.9,35.7,4.4,38.9],[-6,0,36,6,5,40],[-1.4,0,31,1.4,0.9,33.8],[-13.5,0,31.4,-10.5,0,32.6],[-28,0,26.4,-25,0,27.6],[-8.7,0,36.8,-7.3,0.6,38.2],[-27.2,0,36.8,-25.8,0.6,38.2],[10.5,0,31.4,13.5,0,32.6],[25,0,26.4,28,0,27.6],[7.3,0,36.8,8.7,0.6,38.2],[25.8,0,36.8,27.2,0.6,38.2],[-22.7,0,-38.9,-22.4,4.4,-33.9],[-22.4,0,-38.9,-22.1,4.4,-33.9],[-22.1,0,-38.9,-21.8,4.4,-33.9],[-21.8,0,-38.9,-21.5,4.4,-33.9],[-21.5,0,-38.9,-21.2,4.4,-33.9],[-21.2,0,-38.9,-20.9,4.4,-33.9],[-20.9,0,-38.9,-20.6,4.4,-33.9],[-20.6,0,-38.9,-20.3,4.4,-33.9],[-20.3,0,-38.9,-20,4.4,-33.9],[-20,0,-38.9,-19.7,4.4,-33.9],[-19.7,0,-38.9,-19.4,4.4,-33.9],[-19.4,0,-38.9,-19.1,4.4,-33.9],[-19.1,0,-38.9,-18.8,4.4,-33.9],[-18.8,0,-38.9,-18.5,4.4,-33.9],[-18.5,0,-38.9,-18.2,4.4,-33.9],[-18.2,0,-38.9,-17.9,4.4,-33.9],[-17.9,0,-38.9,-17.6,4.4,-33.9],[-17.6,0,-38.9,-17.3,4.4,-33.9],[-35.7,0,-38.9,-35.42,4.4,-33.9],[-35.42,0,-38.9,-35.13,4.4,-33.9],[-35.13,0,-38.9,-34.85,4.4,-33.9],[-34.85,0,-38.9,-34.56,4.4,-33.9],[-34.56,0,-38.9,-34.28,4.4,-33.9],[-34.28,0,-38.9,-33.99,4.4,-33.9],[-33.99,0,-38.9,-33.71,4.4,-33.9],[-33.71,0,-38.9,-33.43,4.4,-33.9],[-33.43,0,-38.9,-33.14,4.4,-33.9],[-33.14,0,-38.9,-32.86,4.4,-33.9],[-32.86,0,-38.9,-32.57,4.4,-33.9],[-32.57,0,-38.9,-32.29,4.4,-33.9],[-32.29,0,-38.9,-32.01,4.4,-33.9],[-32.01,0,-38.9,-31.72,4.4,-33.9],[-31.72,0,-38.9,-31.44,4.4,-33.9],[-31.44,0,-38.9,-31.15,4.4,-33.9],[-31.15,0,-38.9,-30.87,4.4,-33.9],[-30.87,0,-38.9,-30.58,4.4,-33.9],[-30.58,0,-38.9,-30.3,4.4,-33.9],[17.3,0,-38.9,17.6,4.4,-33.9],[17.6,0,-38.9,17.9,4.4,-33.9],[17.9,0,-38.9,18.2,4.4,-33.9],[18.2,0,-38.9,18.5,4.4,-33.9],[18.5,0,-38.9,18.8,4.4,-33.9],[18.8,0,-38.9,19.1,4.4,-33.9],[19.1,0,-38.9,19.4,4.4,-33.9],[19.4,0,-38.9,19.7,4.4,-33.9],[19.7,0,-38.9,20,4.4,-33.9],[20,0,-38.9,20.3,4.4,-33.9],[20.3,0,-38.9,20.6,4.4,-33.9],[20.6,0,-38.9,20.9,4.4,-33.9],[20.9,0,-38.9,21.2,4.4,-33.9],[21.2,0,-38.9,21.5,4.4,-33.9],[21.5,0,-38.9,21.8,4.4,-33.9],[21.8,0,-38.9,22.1,4.4,-33.9],[22.1,0,-38.9,22.4,4.4,-33.9],[22.4,0,-38.9,22.7,4.4,-33.9],[30.3,0,-38.9,30.58,4.4,-33.9],[30.58,0,-38.9,30.87,4.4,-33.9],[30.87,0,-38.9,31.15,4.4,-33.9],[31.15,0,-38.9,31.44,4.4,-33.9],[31.44,0,-38.9,31.72,4.4,-33.9],[31.72,0,-38.9,32.01,4.4,-33.9],[32.01,0,-38.9,32.29,4.4,-33.9],[32.29,0,-38.9,32.57,4.4,-33.9],[32.57,0,-38.9,32.86,4.4,-33.9],[32.86,0,-38.9,33.14,4.4,-33.9],[33.14,0,-38.9,33.43,4.4,-33.9],[33.43,0,-38.9,33.71,4.4,-33.9],[33.71,0,-38.9,33.99,4.4,-33.9],[33.99,0,-38.9,34.28,4.4,-33.9],[34.28,0,-38.9,34.56,4.4,-33.9],[34.56,0,-38.9,34.85,4.4,-33.9],[34.85,0,-38.9,35.13,4.4,-33.9],[35.13,0,-38.9,35.42,4.4,-33.9],[35.42,0,-38.9,35.7,4.4,-33.9],[-6,0,-40,6,5,-36],[-1.4,0,-33.8,1.4,0.9,-31],[-13.5,0,-32.6,-10.5,0,-31.4],[-28,0,-27.6,-25,0,-26.4],[-8.7,0,-38.2,-7.3,0.6,-36.8],[-27.2,0,-38.2,-25.8,0.6,-36.8],[10.5,0,-32.6,13.5,0,-31.4],[25,0,-27.6,28,0,-26.4],[7.3,0,-38.2,8.7,0.6,-36.8],[25.8,0,-38.2,27.2,0.6,-36.8],[-23.5,0,-19.5,-19.5,3.4,-18.5],[-23.5,0,18.5,-19.5,3.4,19.5],[19.5,0,-19.5,23.5,3.4,-18.5],[19.5,0,18.5,23.5,3.4,19.5],[-15.9,0,-6.5,-15.1,3,-2.5],[-27,0,-7,-25,0,-5],[-15.9,0,2.5,-15.1,3,6.5],[-27,0,5,-25,0,7],[15.1,0,-6.5,15.9,3,-2.5],[25,0,-7,27,0,-5],[15.1,0,2.5,15.9,3,6.5],[25,0,5,27,0,7],[-33,0,-3,-32,4.8,3],[32,0,-3,33,4.8,3],[-3,0,-1.5,3,5,1.5],[22.6,0,-0.6,28.1,3.8,0.6],[21.4,0,8.4,22.6,4.4,9.6],[21.4,0,-9.6,22.6,4.4,-8.4],[-28.1,0,-0.6,-22.6,3.6,0.6],[-23.3,0,10.4,-20.7,0,11.6],[-23.3,0,-11.6,-20.7,0,-10.4],[-38.4,6.95,-1.6,-35.2,7.2,1.6],[-38.3,0,-1.5,-35.3,6.95,1.5],[-38.37,0,-1.57,-38.12,6.95,-1.32],[-38.37,0,1.33,-38.12,6.95,1.58],[-35.47,0,-1.57,-35.22,6.95,-1.32],[-35.47,0,1.33,-35.22,6.95,1.58],[-38.4,7.2,-1.6,-38.2,8.35,1.6],[-38.2,7.2,-1.6,-35.4,8.35,-1.4],[-35.4,7.2,-1.5,-35.2,8.35,-0.6],[-38.2,7.2,1.4,-35.4,8.35,1.6],[-35.4,7.2,0.6,-35.2,8.35,1.5],[35.2,6.95,-1.6,38.4,7.2,1.6],[35.3,0,-1.5,38.3,6.95,1.5],[35.22,0,-1.57,35.47,6.95,-1.32],[35.22,0,1.33,35.47,6.95,1.58],[38.13,0,-1.57,38.38,6.95,-1.32],[38.13,0,1.33,38.38,6.95,1.58],[38.2,7.2,-1.6,38.4,8.35,1.6],[35.4,7.2,-1.6,38.2,8.35,-1.4],[35.2,7.2,-1.5,35.4,8.35,-0.6],[35.4,7.2,1.4,38.2,8.35,1.6],[35.2,7.2,0.6,35.4,8.35,1.5]],"ucurum":[[-6,-1.2,-5,6,0,5],[6,-1.2,-2,10,0,2],[-10,-1.2,-2,-6,0,2],[10,-1.2,-9,28,0,9],[-28,-1.2,-9,-20,0,9],[-17,-1.2,-9,-10,0,9],[-23,-1.2,21,23,0,32],[12,-1.2,9,20,0,21],[-20,-1.2,9,-12,0,21],[-6,-1.2,15,6,0,21],[-6,-1.2,5,-3,0,15],[3,-1.2,5,6,0,15],[6,-1.2,12,12,0,14],[-12,-1.2,12,-6,0,14],[-27,-1.2,9,-24,0,16],[-24,-1.2,14,-20,0,16],[-20,-1.2,2,-17,0,9],[-23,-1.2,-32,23,0,-21],[12,-1.2,-21,20,0,-9],[-20,-1.2,-21,-12,0,-9],[-6,-1.2,-21,6,0,-15],[-6,-1.2,-15,-3,0,-5],[3,-1.2,-15,6,0,-5],[6,-1.2,-14,12,0,-12],[-12,-1.2,-14,-6,0,-12],[-27,-1.2,-16,-24,0,-9],[-24,-1.2,-16,-20,0,-14],[-20,-1.2,-9,-17,0,-2],[-26,-1.2,23,-23,0,28],[23,-1.2,27,25,0,31],[24,-1.2,9,28,0,11],[-10,-1.2,19,-6,0,21],[9,-1.2,17,12,0,20],[-17,-1.2,-11,-14,0,-9],[20,-1.2,-13,24,0,-9],[-27,-1.2,-27,-23,0,-24],[23,-1.2,-24,27,0,-21],[-12,-1.2,-20,-9,0,-16],[6,-1.2,-18,9,0,-15],[-23,-1.2,-13,-20,0,-9],[32,-1.2,-6,38,0,6],[20,-1.2,18,32,0,20],[32,-1.2,13,38,0,21],[33,-1.2,6,38,0,13],[28,-1.2,6,33,0,9],[32.35,0,13.35,32.85,2.9,13.85],[37.15,0,13.35,37.65,2.9,13.85],[32.35,2.9,13.35,37.65,3.5,13.85],[32,0,2,32.4,1.1,5],[37.6,0,0,38,1.1,6],[20,-1.2,-20,32,0,-18],[32,-1.2,-21,38,0,-13],[33,-1.2,-13,38,0,-6],[28,-1.2,-9,33,0,-6],[32.35,0,-16.05,32.85,2.9,-15.55],[37.15,0,-16.05,37.65,2.9,-15.55],[32.35,2.9,-16.05,37.65,3.5,-15.55],[32,0,-5,32.4,1.1,-2],[37.6,0,-6,38,1.1,0],[6.75,0,12,7.25,2.9,12.5],[6.75,0,13.5,7.25,2.9,14],[6.75,2.9,12,7.25,3.5,14],[6.75,0,-12.5,7.25,2.9,-12],[6.75,0,-14,7.25,2.9,-13.5],[6.75,2.9,-14,7.25,3.5,-12],[-38,-1.2,-6,-32,0,6],[-32,-1.2,18,-20,0,20],[-38,-1.2,13,-32,0,21],[-38,-1.2,6,-33,0,13],[-33,-1.2,6,-28,0,9],[-32.85,0,14.95,-32.35,2.9,15.45],[-37.65,0,14.95,-37.15,2.9,15.45],[-37.65,2.9,14.95,-32.35,3.5,15.45],[-32.4,0,2,-32,1.1,5],[-38,0,0,-37.6,1.1,6],[-32,-1.2,-20,-20,0,-18],[-38,-1.2,-21,-32,0,-13],[-38,-1.2,-13,-33,0,-6],[-33,-1.2,-9,-28,0,-6],[-32.85,0,-13.05,-32.35,2.9,-12.55],[-37.65,0,-13.05,-37.15,2.9,-12.55],[-37.65,2.9,-13.05,-32.35,3.5,-12.55],[-32.4,0,-5,-32,1.1,-2],[-38,0,-6,-37.6,1.1,0],[-7.25,0,12,-6.75,2.9,12.5],[-7.25,0,13.5,-6.75,2.9,14],[-7.25,2.9,12,-6.75,3.5,14],[-7.25,0,-12.5,-6.75,2.9,-12],[-7.25,0,-14,-6.75,2.9,-13.5],[-7.25,2.9,-14,-6.75,3.5,-12],[-3,-1.2,13,3,0,15],[-3,-1.2,-15,3,0,-13],[-23,0,21.5,-20,4.5,22.5],[-12,0,21.5,-4,4.5,22.5],[4,0,21.5,12,4.5,22.5],[20,0,21.5,23,4.5,22.5],[-23,0,22.5,-22,4.5,31.5],[22,0,22.5,23,4.5,31.5],[-23,0,31,23,4.5,32],[6,-14,16.9,12,7.8,18.3],[-12.1,-14,16.2,-6.7,6,17.8],[-0.6,-14,9.7,1.4,7,12.7],[25,-14,14.3,31,6.6,15.7],[21,-14,12.3,27,7.6,13.7],[-23,0,-22.5,-20,4.5,-21.5],[-12,0,-22.5,-4,4.5,-21.5],[4,0,-22.5,12,4.5,-21.5],[20,0,-22.5,23,4.5,-21.5],[-23,0,-31.5,-22,4.5,-22.5],[22,0,-31.5,23,4.5,-22.5],[-23,0,-32,23,4.5,-31],[7.7,-14,-17.5,12.3,6.2,-15.3],[-10.9,-14,-19.2,-5.5,8.4,-18],[-2.1,-14,-11.4,0.9,7.4,-9.4],[-32,-14,-10.7,-28,6.4,-9.3],[12.5,0,17.5,17.5,3.4,18.5],[-17.5,0,17.5,-12.5,3.4,18.5],[-1.5,0,18.5,3.5,3.4,19.5],[-23.5,0,18.5,-18.5,3.4,19.5],[18.5,0,18.5,23.5,3.4,19.5],[-17.5,0,-18.5,-12.5,3.4,-17.5],[13.5,0,-19.5,18.5,3.4,-18.5],[-5,0,-19.5,-1,3.4,-18.5],[1,0,-19.5,5,3.4,-18.5],[-23.5,0,-19.5,-18.5,3.4,-18.5],[12.6,0,2.4,13.4,3,6.4],[19.8,0,5.4,24.2,3,6.2],[26,0,-7.8,26.8,3,-4.2],[-16.7,0,-6.6,-12.5,3,-5.8],[-24.8,0,-5.8,-24,3,-1.8],[-24.4,0,6,-20.8,3,6.8],[-1.5,0,-1.5,1.5,3.2,1.5],[23,0,-2,28,2.6,2],[18,6.95,-7.6,21.2,7.2,-4.4],[18.1,0,-7.5,21.1,6.95,-4.5],[18.03,0,-7.57,18.28,6.95,-7.32],[18.03,0,-4.67,18.28,6.95,-4.42],[20.93,0,-7.57,21.18,6.95,-7.32],[20.93,0,-4.67,21.18,6.95,-4.42],[21,7.2,-7.6,21.2,8.35,-4.4],[18.2,7.2,-7.6,21,8.35,-7.4],[18,7.2,-7.5,18.2,8.35,-6.6],[18.2,7.2,-4.6,21,8.35,-4.4],[18,7.2,-5.4,18.2,8.35,-4.5],[-15,6.95,4,-11.8,7.2,7.2],[-14.9,0,4.1,-11.9,6.95,7.1],[-14.97,0,4.02,-14.72,6.95,4.27],[-14.97,0,6.93,-14.72,6.95,7.18],[-12.07,0,4.02,-11.82,6.95,4.27],[-12.07,0,6.93,-11.82,6.95,7.18],[-12,7.2,4,-11.8,8.35,7.2],[-14.8,7.2,4,-12,8.35,4.2],[-15,7.2,4.1,-14.8,8.35,5],[-14.8,7.2,7,-12,8.35,7.2],[-15,7.2,6.2,-14.8,8.35,7.1]]};

const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("OK");
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });
const names = new Map(); // ad anahtarı -> adı tutan bağlantı (sunucu geneli)
const rooms = new Map(); // kod -> { code, public, hostId, nextId, settings, players: Map, match }

const MODES = [1, 2, 3, 5, 10];
const DIFFS = ["easy", "normal", "hard"];
const MAPS = ["arena", "kasbah", "ucurum"]; // ilk harita varsayılan
const MAP_HALF = { kasbah: 40, ucurum: 40 }; // yarı genişlik; yazılmayan haritalar 32 (index.html MAPS.half ile aynı olmalı)
const ENTER_TIMEOUT_MS = 20000; // herkesin oyuna girmesi için en uzun bekleme
const ROUND_END_MS = 5000;
// tur süresi moda göre (saniye)
const roundTimeMs = (mode) => Number(process.env.ROUND_TIME_MS) || ({ 1: 60, 2: 90, 3: 120, 5: 150, 10: 180 })[mode] * 1000;
const MAX_ARMOR = 50; // index.html'deki en yüksek zırh
const DIE_GRACE_MS = 2000; // ölümcül hasardan sonra istemcinin "die" göndermesi için süre
// Yalnızca maç içinde anlamlı mesajlar: güncel maç kimliğini (mid) taşımak zorunda
const IN_MATCH = new Set(["loadout", "state", "shot", "nade", "hit", "drop", "pickup", "die", "req", "gift", "refund", "ping", "pad"]);
const DEFAULTS = { map: MAPS[0], mode: 1, limit: 5, money: 800, buyTime: 15, hp: 100, ff: false, barrier: true, bots: false, diff: "normal" };

// Silah sınırları: [taban hasar, atış aralığı (sn), saçma, mesafe düşüşü]. index.html'deki BALANCE ile aynı tutulmalı!
const WEAPONS = {
  SPARK: [24, 0.2, 1, [12, 30, 0.7]], THORN: [15, 0.09, 1, [8, 25, 0.55]], WHISPER: [30, 0.15, 1, [20, 45, 0.83]],
  ARBITER: [55, 0.45, 1, [15, 35, 0.75]], BUZZ: [14, 0.065, 1, [8, 25, 0.55]], DOWNPOUR: [17, 0.075, 1, [10, 30, 0.6]],
  BREACHER: [13, 0.85, 8], CYCLONE: [10, 0.38, 8], FALCON: [90, 1.1, 1, [35, 60, 0.9]],
  HARPOON: [50, 0.28, 1, [30, 55, 0.85]], TEMPEST: [27, 0.105, 1, [25, 50, 0.85]], SLEDGE: [22, 0.1, 1, [20, 45, 0.75]],
  DOOMSDAY: [22, 0.075, 1, [20, 45, 0.75]], PINNACLE: [150, 1.4, 1],
};
const HEAD_MULT = 2.4;
const KNIFE_NAME = "COMMANDO KNIFE";
const KNIFE_RATE = 0.45;
const KNIFE_RANGE = 6; // 2.4 m erişim + gövde + gecikme payı
const NADE_NAME = "EL BOMBASI";
const NADE_MIN_MS = 1200; // fitil: bot 1.7, oyuncu 2.2 sn; daha erken patlama olamaz
const NADE_WINDOW_MS = 5000;
const RATE_SLACK_MS = 800; // ağda yığılıp birlikte gelen paketler için pay
const LAG_DIST = 4; // konum gecikmesi payı (m)

const TRAIL_MS = 600; // ağ gecikmesi payı: bu süre içindeki konumlardan biri görüyorsa isabet geçerli
const WALL_SHRINK = 0.05;
const EYES = [1.65, 1.1, 0.85]; // ayakta, eğilmiş, kayarken
const BODY_POINTS = [];
for (const y of [1.75, 1.4, 1, 0.5, 0.2]) for (const [x, z] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) BODY_POINTS.push([x, y, z]);

function addTrail(p) {
  const now = Date.now();
  const trail = (p.trail ||= []);
  // ~100 ms'de bir örnek yeter
  if (!trail.length || now - trail[trail.length - 1].at >= 90) trail.push({ ...p.pos, at: now });
  while (trail.length && now - trail[0].at > TRAIL_MS) trail.shift();
}

// a ile b arasındaki doğru parçası kutudan geçiyor mu
function crosses(a, b, box) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    const min = box[i] + WALL_SHRINK, max = box[i + 3] - WALL_SHRINK;
    if (Math.abs(d) < 1e-9) {
      if (a[i] < min || a[i] > max) return false;
      continue;
    }
    const u = (min - a[i]) / d, v = (max - a[i]) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}

// Yalnızca hiçbir göz/gövde/konum birleşimi açık değilse false döner; konum bilinmiyorsa engellemez
function hasSight(map, from, to) {
  if (from === to || !from.pos || !to.pos) return true;
  const walls = WALLS[map] || [];
  const recent = (p) => [p.pos, ...(p.trail || []).filter((s) => Date.now() - s.at <= TRAIL_MS)];
  const targets = recent(to);
  for (const s of recent(from)) {
    for (const t of targets) {
      for (const eye of EYES) {
        const a = [s.x, s.y + eye, s.z];
        for (const [x, y, z] of BODY_POINTS) {
          const b = [t.x + x, t.y + y, t.z + z];
          if (!walls.some((w) => crosses(a, b, w))) return true;
        }
      }
    }
  }
  return false;
}

// Bu isabette kabul edilebilecek en yüksek ham hasar; imkânsızsa 0
function maxDamage(match, from, to, msg) {
  const dist = from.pos && to.pos ? Math.hypot(from.pos.x - to.pos.x, from.pos.z - to.pos.z) : 0;
  const now = Date.now();
  if (msg.name === NADE_NAME) {
    // önce bomba atılmış olmalı; her bomba her hedefe bir kez hasar verir
    const nade = (match.nades.get(from.id) || []).find((n) => now - n.at >= NADE_MIN_MS && now - n.at < NADE_WINDOW_MS && !n.hit.has(to.id));
    if (!nade) return 0;
    nade.hit.add(to.id);
    return 100;
  }
  let cap, rate;
  if (msg.name === KNIFE_NAME) {
    if (dist > KNIFE_RANGE) return 0;
    cap = 270; // ağır saplama 75, sırttan x2, kafa x1.8
    rate = KNIFE_RATE;
  } else {
    if (!Object.hasOwn(WEAPONS, msg.name)) return 0;
    const [dmg, interval, pellets, fall] = WEAPONS[msg.name];
    const d = Math.max(0, dist - LAG_DIST);
    let k = 1;
    if (pellets > 1) k = Math.min(1, Math.max(0.3, 1.3 - d / 30));
    else if (fall) k = 1 - (1 - fall[2]) * Math.min(1, Math.max(0, (d - fall[0]) / (fall[1] - fall[0])));
    cap = dmg * pellets * k * (msg.head ? HEAD_MULT : 1);
    rate = interval;
  }
  // atış hızı: atan-hedef çifti başına (bir pompalı atışı birden çok hedefe değebilir)
  const key = from.id + ":" + to.id;
  const next = Math.max(match.fire.get(key) || 0, now);
  if (next - now > RATE_SLACK_MS) return 0;
  match.fire.set(key, next + rate * 900);
  return cap;
}

// Ekonomi. Sıra index.html'deki weapons dizisiyle, fiyatlar BALANCE ile aynı tutulmalı (13 = bıçak)
const PRICES = [2900, 1800, 0, 800, 1800, 4700, 500, 1200, 2300, 2500, 2000, 3000, 4500, null, 500];
const SIDES = new Set([2, 3, 6, 14]);
const WIN_REWARD = 3000, LOSS_REWARD = 1900, MONEY_CAP = 9000;
const isGun = (w) => Number.isInteger(w) && PRICES[w] != null;
const slotOf = (w) => (SIDES.has(w) ? "sidearm" : "primary");
// own: eldekiler, base: tur başındakiler, paid: bu turda ödenen (satınca geri döner)
// Zırh/bomba harcaması tutulmaz: sunucudaki para yalnızca üst sınırdır, dürüst oyuncu reddedilmez
const newEco = (money) => ({ money, own: { primary: null, sidearm: 2 }, base: { primary: null, sidearm: 2 }, paid: { primary: 0, sidearm: 0 } });
const ecoOf = (room, p) => (p.eco ||= newEco(room.settings.money));
const owns = (p, w) => isGun(w) && p.eco?.own[slotOf(w)] === w;
// satın alma dışı el değiştirme (yerden alma, hediye, bırakma)
function setGun(eco, slot, w) {
  eco.own[slot] = eco.base[slot] = w;
  eco.paid[slot] = 0;
}

// Hız sınırları: [saniyede yenilenen hak, en fazla birikim]. Birikim, ağda yığılan paketlere pay bırakır
const LIMITS = {
  all: [1200, 2400], // bağlantı başına her mesaj (10'a 10 botlu odanın kurucusu rahat sığar)
  state: [30, 60], // oyuncu/bot başına; istemci 20 Hz gönderir
  shot: [25, 40], // oyuncu/bot başına; en hızlı silah saniyede ~15 atar
  nade: [2, 4], // oyuncu/bot başına
  chat: [1, 5],
  req: [3, 10],
  settings: [5, 20],
  team: [2, 6],
  list_rooms: [2, 6],
  set_name: [0.5, 8], // IP başına
  create: [0.1, 3], // IP başına: art arda 3, sonra 10 sn'de 1
  join: [1, 10], // IP başına: oda kodu denemeyi de yavaşlatır
};
const PER_ACTOR = new Set(["state", "shot", "nade"]); // kurucu botlar adına da gönderir
const MAX_ROOMS = 200;
const ipRates = new Map(); // ip -> Map(tür -> kova); yeniden bağlanmak sınırı sıfırlamasın

function allow(buckets, type) {
  const [rate, burst] = LIMITS[type];
  const now = Date.now();
  let b = buckets.get(type);
  if (!b) buckets.set(type, (b = { left: burst, at: now }));
  b.left = Math.min(burst, b.left + ((now - b.at) / 1000) * rate);
  b.at = now;
  if (b.left < 1) return false;
  b.left--;
  return true;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, except) {
  for (const p of room.players.values()) if (p.ws !== except) send(p.ws, msg);
}

function clampInt(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanText(v, max) {
  return String(v || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

// Aynı görünen isimler aynı sayılır: büyük/küçük harf, I/İ/ı/i, fazladan boşluk ve görünmez karakter farkı yok
const nameKey = (name) => name.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr").replace(/ı/g, "i");

const members = (room, team) => [...room.players.values()].filter((p) => p.team === team);
const humans = (room) => [...room.players.values()].filter((p) => !p.bot);

function newCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (rooms.has(code));
  return code;
}

// Yalnızca public odalar; doluluk gerçek oyuncu sayısıdır (botlar yerini oyunculara bırakır)
function roomList() {
  return [...rooms.values()]
    .filter((r) => r.public)
    .map((r) => ({ code: r.code, map: r.settings.map, mode: r.settings.mode, count: humans(r).length, max: r.settings.mode * 2, playing: !!r.match }));
}

const sendRooms = (ws) => send(ws, { t: "rooms", rooms: roomList() });

// Arka arkaya gelen değişiklikleri tek mesajda toplar; yalnızca odada olmayanlara gider
let listTimer = null;
function publishRooms() {
  if (listTimer) return;
  listTimer = setTimeout(() => {
    listTimer = null;
    for (const ws of wss.clients) if (!ws.room) sendRooms(ws);
  }, 100);
}

// Botlar açıksa boş slotları doldurur, kapalıysa hepsini kaldırır
function fillBots(room) {
  const size = room.settings.mode;
  const match = room.match;
  const running = !!match && match.phase !== "over";
  // maç sürerken henüz oyuna girmemiş oyuncu botun yerini almaz
  const plays = (p) => p.bot || !running || p.entered;
  for (const team of [1, 2]) {
    let list = members(room, team).filter(plays);
    for (const bot of list.filter((p) => p.bot).reverse()) {
      if (room.settings.bots && list.length <= size) break;
      // tur ortasında hayattaki bot silinmez, yoksa biri katıldığı anda tur biterdi
      if (running && match.phase === "live" && match.alive.has(bot.id)) continue;
      room.players.delete(bot.id);
      list = list.filter((p) => p !== bot);
    }
    for (let n = list.length; room.settings.bots && n < size; n++) {
      const id = room.nextId++;
      room.players.set(id, { id, ws: null, bot: true, team, name: "Bot " + id });
    }
  }
}

// Bot listesi değiştiyse odadakilere de bildir
function refreshBots(room) {
  const before = [...room.players.keys()].join();
  fillBots(room);
  if ([...room.players.keys()].join() !== before) sendLobby(room);
}

function sendLobby(room) {
  broadcast(room, {
    t: "lobby",
    code: room.code,
    host: room.hostId,
    settings: room.settings,
    playing: !!room.match,
    over: room.match?.phase === "over",
    mid: room.matchSeq,
    public: room.public,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, ready: p.bot || !!p.entered })),
  });
  publishRooms(); // katılma, ayrılma, ayar ve maç durumu değişiklikleri buradan geçer
}

function stopMatch(room) {
  if (!room.match) return;
  clearTimeout(room.match.timer);
  room.match = null;
  for (const p of room.players.values()) p.entered = false;
}

// Her maç yepyeni bir nesnedir: önceki maçtan hiçbir alan taşınmaz. Oda, takımlar ve ayarlar kalır.
function startMatch(room) {
  if ((room.match && room.match.phase !== "over") || !members(room, 1).length || !members(room, 2).length) return false;
  if (room.match) clearTimeout(room.match.timer);
  room.match = { id: ++room.matchSeq, phase: "wait", round: 0, score: { 1: 0, 2: 0 }, alive: new Set(), stats: {}, damage: new Map(), taken: new Map(), fire: new Map(), nades: new Map(), drops: new Map(), dropId: 0, requests: new Map(), gifts: [], buyEnds: 0, result: null, timer: null };
  for (const p of room.players.values()) {
    p.got = null;
    p.pos = null;
    p.trail = [];
    p.eco = null;
    p.died = false;
  }
  // oyundaki oyuncular "entered" kalır; herkes içerideyse beklemeden başlar
  sendLobby(room);
  if (humans(room).every((p) => p.entered)) startBuyPhase(room, true);
  else room.match.timer = setTimeout(() => startBuyPhase(room, true), ENTER_TIMEOUT_MS);
  return true;
}

function matchResult(room, winner) {
  const m = room.match;
  const players = [...room.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, k: 0, d: 0, a: 0, h: 0, ...m.stats[p.id] }));
  // MVP kazanan takımdan: öldürme*2 + asist, eşitlikte az ölüm, sonra kafa vuruşu
  const points = (p) => p.k * 2 + p.a;
  const mvp = players.filter((p) => p.team === winner).sort((x, y) => points(y) - points(x) || x.d - y.d || y.h - x.h || x.id - y.id)[0] || null;
  return { winner, score: { ...m.score }, players, mvp };
}

const matchEndMessage = (room) => ({
  t: "match_end",
  mid: room.match.id,
  round: room.match.round,
  result: room.match.result,
  drops: [...room.match.drops.values()],
});

function buyMessage(room, fresh, duration) {
  const m = room.match;
  return {
    t: "buy_phase",
    mid: m.id,
    round: m.round,
    duration,
    fresh,
    settings: room.settings,
    score: m.score,
    alive: [...m.alive],
    stats: m.stats,
    drops: [...m.drops.values()],
  };
}

function startBuyPhase(room, fresh) {
  const match = room.match;
  if (!match || match.phase === "over") return;
  clearTimeout(match.timer);
  refreshBots(room);
  // bir takımda oynayacak kimse yoksa karşı takıma bedava tur yazılmasın: bekle
  if (![1, 2].every((team) => members(room, team).some((p) => p.bot || p.entered))) {
    match.phase = "wait";
    match.expired = true;
    broadcast(room, { t: "notice", text: "Rakip takımın oyuna girmesi bekleniyor…" });
    return;
  }
  match.damage.clear(); // asist kayıtları tur başına
  match.taken.clear();
  match.fire.clear();
  match.nades.clear();
  match.drops.clear();
  match.requests.clear(); // silah istekleri satın alma aşamasına özeldir
  match.gifts = [];
  for (const p of room.players.values()) {
    p.got = null;
    p.trail = []; // doğma noktasına dönüş: eski konumlar geçersiz
    p.hp = room.settings.hp;
    const eco = ecoOf(room, p);
    if (p.died) Object.assign(eco, newEco(eco.money)); // ölen silahlarını kaybeder
    p.died = false;
    eco.base = { ...eco.own };
    eco.paid = { primary: 0, sidearm: 0 };
  }
  match.round++;
  match.phase = "buy";
  match.alive = new Set([...room.players.values()].filter((p) => p.bot || p.entered).map((p) => p.id));
  const duration = room.settings.buyTime;
  match.buyEnds = Date.now() + duration * 1000;
  broadcast(room, buyMessage(room, fresh, duration));
  match.timer = setTimeout(() => startRound(room), duration * 1000);
}

function startRound(room) {
  const match = room.match;
  if (!match) return;
  match.phase = "live";
  const time = roundTimeMs(room.settings.mode);
  match.liveEnds = Date.now() + time;
  match.timer = setTimeout(() => timeUp(room, match), time);
  broadcast(room, { t: "round_start", round: match.round, score: match.score, duration: time / 1000 });
  checkWipe(room);
}

function checkWipe(room) {
  const match = room.match;
  if (!match || match.phase !== "live") return; // aynı tur iki kez sayılmasın
  const up = (team) => members(room, team).some((p) => match.alive.has(p.id));
  const one = up(1);
  const two = up(2);
  if (one && two) return;
  finishRound(room, one ? 1 : 2);
}

// Süre doldu: hayatta kalanı çok olan takım, eşitse toplam canı yüksek olan; o da eşitse berabere
function timeUp(room, match) {
  if (room.match !== match || match.phase !== "live") return;
  const up = (team) => members(room, team).filter((p) => match.alive.has(p.id));
  const hp = (list) => list.reduce((sum, p) => sum + (p.hp ?? room.settings.hp), 0);
  const one = up(1);
  const two = up(2);
  const diff = one.length - two.length || Math.round(hp(one) - hp(two));
  finishRound(room, diff > 0 ? 1 : diff < 0 ? 2 : 0);
}

// winner 0 = berabere, skor değişmez
function finishRound(room, winner) {
  const match = room.match;
  if (winner) match.score[winner]++;
  for (const p of room.players.values()) {
    const eco = ecoOf(room, p);
    eco.money = Math.min(MONEY_CAP, eco.money + (p.team === winner ? WIN_REWARD : LOSS_REWARD));
  }
  clearTimeout(match.timer);
  if (winner && match.score[winner] >= room.settings.limit) {
    // Kilit: zamanlayıcı kurulmaz, yeni maç yalnızca next_match ile başlar
    match.phase = "over";
    match.result = matchResult(room, winner);
    broadcast(room, matchEndMessage(room));
    publishRooms();
    return;
  }
  match.phase = "end";
  broadcast(room, { t: "round_end", winner, round: match.round, score: match.score });
  match.timer = setTimeout(() => startBuyPhase(room, false), ROUND_END_MS);
}

function leave(ws) {
  const room = rooms.get(ws.room);
  ws.room = null;
  if (!room) return;
  room.players.delete(ws.id);
  const rest = humans(room);
  if (!rest.length) {
    stopMatch(room);
    rooms.delete(room.code);
    publishRooms();
    return;
  }
  if (room.hostId === ws.id) {
    room.hostId = rest[0].id;
    // yeni kurucu rakip botların ekonomisini hiç görmedi: devralabilmesi için gönder
    const bots = [...room.players.values()].filter((p) => p.bot && p.eco_state).map((p) => ({ id: p.id, eco: p.eco_state }));
    if (bots.length) send(rest[0].ws, { t: "bot_eco", bots });
  }
  fillBots(room);
  // maç bittiyse sonuç ekranı korunur; eksik takım sonraki maçı başlatırken denetlenir
  if (room.match && room.match.phase !== "over" && (!members(room, 1).length || !members(room, 2).length)) {
    stopMatch(room);
    fillBots(room);
    broadcast(room, { t: "abort" });
  }
  sendLobby(room);
  if (room.match && room.match.phase === "wait" && rest.every((p) => p.entered)) startBuyPhase(room, room.match.round === 0);
  else checkWipe(room);
}

// Tur ortasında gelene aşamayı ve hayattakileri bildirir (izleyici modu ve bot devri için)
function sendPhase(room, ws) {
  const match = room.match;
  if (!["buy", "live", "end"].includes(match?.phase)) return;
  send(ws, { t: "phase", phase: match.phase, alive: [...match.alive], stats: match.stats });
}

function addHuman(room, ws, name) {
  const size = room.settings.mode;
  const count = (team) => members(room, team).filter((p) => !p.bot).length;
  const team = count(1) <= count(2) ? 1 : 2;
  if (count(team) >= size) return send(ws, { t: "error", text: "Oda dolu." });
  // eski sayfa bu haritayı çizemez: farklı geometride oynamasın
  if (!ws.maps.includes(room.settings.map)) return send(ws, { t: "error", text: "Bu odanın haritası için sayfayı yenile." });
  const id = room.nextId++;
  room.players.set(id, { id, ws, name, team, bot: false, entered: false });
  ws.room = room.code;
  ws.id = id;
  if (!room.hostId) room.hostId = id;
  fillBots(room);
  send(ws, { t: "joined", id });
  sendLobby(room);
  if (room.match?.phase === "over") send(ws, matchEndMessage(room));
  sendPhase(room, ws); // oyuna girmeden kuruculuk geçebilir
  checkWipe(room); // yerine girilen bot takımın son hayattakisi olabilir
}

function applySettings(room, s) {
  const old = room.settings;
  const mode = MODES.includes(Number(s.mode)) ? Number(s.mode) : old.mode;
  const fits = [1, 2].every((team) => members(room, team).filter((p) => !p.bot).length <= mode);
  // harita ancak odadaki herkes destekliyorsa değişir
  const mapOk = MAPS.includes(s.map) && humans(room).every((p) => p.ws.maps.includes(s.map));
  room.settings = {
    map: mapOk ? s.map : old.map,
    mode: fits ? mode : old.mode,
    limit: clampInt(s.limit, 1, 50, old.limit),
    money: clampInt(s.money, 0, 9000, old.money),
    buyTime: clampInt(s.buyTime, 3, 60, old.buyTime),
    hp: clampInt(s.hp, 1, 500, old.hp),
    ff: !!s.ff,
    barrier: !!s.barrier,
    bots: !!s.bots,
    diff: DIFFS.includes(s.diff) ? s.diff : old.diff,
  };
  fillBots(room);
  sendLobby(room);
}

// Yerdeki silahların tek doğru kaynağı sunucudur
function cleanGun(g, map) {
  const half = MAP_HALF[map] || 32;
  if (!g || !Number.isInteger(g.w) || g.w < 0 || g.w > 63 || ![g.x, g.y, g.z].every(Number.isFinite)) return null;
  const limit = (v, min, max) => Math.min(max, Math.max(min, v));
  return { w: g.w, mag: clampInt(g.mag, 0, 999, 0), res: clampInt(g.res, 0, 999, 0), x: limit(g.x, -half, half), y: limit(g.y, 0, 30), z: limit(g.z, -half, half) };
}

function addDrop(match, gun) {
  const d = { ...gun, id: ++match.dropId };
  match.drops.set(d.id, d);
  if (match.drops.size > 64) match.drops.delete(match.drops.keys().next().value);
  return d;
}

const canCarry = (match, p) => !!match && match.phase !== "wait" && match.alive.has(p.id);
const near = (p, g) => !p.pos || Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 4;
// Kule güvertesindeki (y=3.6) silah aşağıdan, yerdeki silah yukarıdan alınamaz; pay ağ gecikmesi için
const sameLevel = (p, g) => !Number.isFinite(p.pos?.y) || Math.abs(p.pos.y - g.y) < 2.5;
// Konumu uymayan silah yok edilmez, oyuncunun bilinen konumuna bırakılır
const placed = (p, g) => (near(p, g) ? g : { ...g, x: p.pos.x, z: p.pos.z });

function dropOnDeath(room, who, msg) {
  let guns = (Array.isArray(msg.guns) ? msg.guns.slice(0, 1) : []).map((g) => cleanGun(g, room.settings.map)).filter((g) => g && owns(who, g.w));
  // ölen oyuncu son aldığı silahın onayını henüz görmediyse envanteri eskidir
  if (who.got && msg.seq !== who.got.seq) {
    // yeni alınan ana silahsa o düşer; tabancaysa yalnızca eldeki tek silah eski tabancaysa (ya da hiç yoksa)
    if (!who.got.side || !guns.length || guns[0].w === who.got.out) guns = [cleanGun(who.got.gun, room.settings.map)];
  }
  who.got = null;
  for (const g of guns) broadcast(room, { t: "dropped", d: addDrop(room.match, g), by: who.id });
}

// takım içi mesaj; bot kararlarını kurucu verdiği için o da alır
function toTeam(room, team, msg) {
  for (const p of room.players.values()) if (p.team === team || p.id === room.hostId) send(p.ws, msg);
}

// hediye silahın kaydını çıkarır (satıldı ya da yere düştü); yoksa undefined
function takeGift(match, to, w, from) {
  const i = match.gifts.findIndex((g) => g.to === to && g.w === w && (from === undefined || g.from === from));
  return i < 0 ? undefined : match.gifts.splice(i, 1)[0];
}

// id yoksa gönderenin kendisi; varsa gönderenin kendi id'si ya da (kurucu için) bir bot olmalı.
// Aksi halde null: silinmiş botun gecikmiş mesajı gönderene yazılmasın
function actor(room, ws, id) {
  const p = room.players.get(id === undefined ? ws.id : id);
  return p && (p.id === ws.id || (p.bot && ws.id === room.hostId)) ? p : null;
}

const handlers = {
  team(room, me, msg) {
    const team = msg.team === 2 ? 2 : 1;
    if ((room.match && room.match.phase !== "over") || me.team === team) return; // maç bitince takım dengelenebilir
    if (members(room, team).filter((p) => !p.bot).length >= room.settings.mode) return;
    me.team = team;
    fillBots(room);
    sendLobby(room);
  },
  settings(room, me, msg) {
    // maç bittikten sonra da (sonraki maç ekranı) kurucu ayar değiştirebilir
    const open = !room.match || room.match.phase === "over";
    if (me.id === room.hostId && open && msg.settings) applySettings(room, msg.settings);
  },
  start(room, me) {
    if (me.id === room.hostId && !room.match && !startMatch(room)) {
      send(me.ws, { t: "notice", text: "İki takımda da en az bir oyuncu veya bot olmalı." });
    }
  },
  next_match(room, me, msg) {
    // mid eşleşmesi çift tıklamayı ve gecikmiş isteği eler
    if (me.id !== room.hostId || room.match?.phase !== "over" || msg.mid !== room.match.id) return;
    if (!startMatch(room)) send(me.ws, { t: "notice", text: "İki takımda da en az bir oyuncu veya bot olmalı." });
  },
  enter(room, me) {
    const match = room.match;
    if (!match || me.entered) return;
    me.entered = true;
    if (match.phase === "over") {
      send(me.ws, matchEndMessage(room));
    } else if (match.phase === "wait") {
      sendLobby(room); // bekleme ekranındaki hazır listesi güncellensin
      if (match.expired || humans(room).every((p) => p.entered)) startBuyPhase(room, match.round === 0);
    } else if (match.phase === "buy") {
      match.alive.add(me.id);
      refreshBots(room);
      send(me.ws, buyMessage(room, true, Math.max(1, (match.buyEnds - Date.now()) / 1000)));
    } else {
      const left = match.phase === "live" ? Math.max(0, (match.liveEnds - Date.now()) / 1000) : 0;
      sendPhase(room, me.ws); // istemci girerken durumunu sıfırlar, yeniden gönder
      send(me.ws, { t: "drops", drops: [...match.drops.values()], round: match.round, score: match.score, left });
    }
  },
  chat(room, me, msg) {
    const text = cleanText(msg.text, 80);
    if (text) broadcast(room, { t: "chat", name: me.name, team: me.team, text });
  },
  state(room, me, msg, ws) {
    const who = actor(room, ws, msg.id);
    if (!who) return;
    if (msg.t === "state") {
      // kaba sınır kontrolü: bozuk paket atılır, aşırı değerler sıkıştırılır
      if (![msg.x, msg.y, msg.z, msg.hp].every(Number.isFinite)) return;
      const match = room.match;
      const half = MAP_HALF[room.settings.map] || 32;
      const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
      // sunucunun ölü saydığı oyuncu başkalarına canlı görünemez
      const dead = match && (match.phase === "live" || match.phase === "end") && !match.alive.has(who.id);
      msg = { ...msg, x: clamp(msg.x, -half, half), y: clamp(msg.y, -100, 40), z: clamp(msg.z, -half, half), hp: dead ? 0 : clamp(msg.hp, 0, room.settings.hp) };
      who.pos = { x: msg.x, y: msg.y, z: msg.z };
      addTrail(who);
      if (match?.phase === "live") who.hp = msg.hp;
      if (who.bot && msg.eco) {
        who.eco_state = msg.eco; // botun para ve envanteri (kuruculuk devri için)
        msg.ar = Number(msg.eco.armor) || 0; // rakip eco'yu görmez; hasar tahmini için yalnızca zırh
      }
      // para, yedek mermi ve bombalar yalnızca takım arkadaşlarına gider
      const full = { ...msg, id: who.id };
      const { eco, res, nd, ns, ...open } = full;
      for (const p of room.players.values()) if (p.ws !== ws) send(p.ws, p.team === who.team ? full : open);
      return;
    }
    broadcast(room, { ...msg, id: who.id }, ws);
  },
  shot(room, me, msg, ws) {
    // Ölüler (izleyiciler) ateş edemez
    const match = room.match;
    const who = actor(room, ws, msg.id);
    if (!who || (match && match.phase === "live" && !match.alive.has(who.id))) return;
    handlers.state(room, me, msg, ws);
  },
  // işaret yalnızca takıma gider; ped mesajı yalnızca ses içindir
  ping(room, me, msg) {
    const { k, x, y, z } = msg, now = Date.now();
    if (!Number.isInteger(k) || k < 0 || k > 4 || ![x, y, z].every(Number.isFinite) || now - (me.pingAt || 0) < 600) return;
    me.pingAt = now;
    for (const p of room.players.values()) if (p !== me && p.team === me.team) send(p.ws, { t: "ping", from: me.id, k, x, y, z });
  },
  pad(room, me, msg) {
    if (msg.i !== 0 && msg.i !== 1) return;
    for (const p of room.players.values()) if (p !== me) send(p.ws, { t: "pad", i: msg.i });
  },
  nade(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    // yalnızca hasar verebilecek el bombaları kaydedilir; turda en fazla 2
    if (who && msg.k === "he" && match.alive.has(who.id) && (match.phase === "live" || (match.phase === "buy" && match.buyEnds - Date.now() < 3000))) {
      const list = match.nades.get(who.id) || [];
      if (list.length < 2) match.nades.set(who.id, [...list, { at: Date.now(), hit: new Set() }]);
    }
    handlers.shot(room, me, msg, ws);
  },
  hit(room, me, msg, ws) {
    const match = room.match;
    if (!match || match.phase !== "live") return;
    const from = actor(room, ws, msg.from);
    const to = room.players.get(msg.to);
    let dmg = Number(msg.dmg);
    // atıldıktan sonra sahibi ölse de el bombası hasar verir
    const thrown = msg.name === NADE_NAME;
    if (!from || !to || !match.alive.has(to.id) || (!match.alive.has(from.id) && !thrown) || !Number.isFinite(dmg)) return;
    if (to !== from && to.team === from.team && !room.settings.ff) return;
    dmg = Math.min(dmg, maxDamage(match, from, to, msg));
    if (!(dmg > 0)) return;
    // duvar arkasından isabet kabul edilmez (el bombası hariç: patlama noktası sunucuda bilinmiyor)
    if (!thrown && !hasSight(room.settings.map, from, to)) return;
    if (to.team !== from.team) {
      if (!match.damage.has(to.id)) match.damage.set(to.id, new Set());
      match.damage.get(to.id).add(from.id);
    }
    const owner = to.bot ? room.players.get(room.hostId) : to;
    send(owner.ws, {
      t: "hit",
      from: from.id,
      to: to.id,
      dmg,
      head: !!msg.head,
      name: cleanText(msg.name, 30),
    });
    // Güvenlik ağı: zırh dahil ölmesi gerekenin iki katı ham hasar alan hâlâ "die" göndermediyse öldür
    const total = (match.taken.get(to.id) || 0) + dmg;
    match.taken.set(to.id, total);
    const limit = 2 * (room.settings.hp + MAX_ARMOR);
    // yalnızca sınırın ilk aşıldığı isabette tek zamanlayıcı kurulur
    if (total < limit || total - dmg >= limit) return;
    const round = match.round;
    setTimeout(() => {
      // tur/maç değiştiyse, oyuncu öldüyse ya da çıktıysa dokunma
      if (room.match !== match || match.round !== round || match.phase !== "live") return;
      if (room.players.get(to.id) !== to || !match.alive.has(to.id)) return;
      kill(room, to, { by: from.id, name: cleanText(msg.name, 30), head: !!msg.head });
    }, DIE_GRACE_MS);
  },
  drop(room, me, msg) {
    const gun = cleanGun(msg.gun, room.settings.map);
    if (!canCarry(room.match, me) || !gun || !owns(me, gun.w)) return send(me.ws, { t: "drop_fail" });
    setGun(me.eco, slotOf(gun.w), null);
    takeGift(room.match, me.id, gun.w); // yere düşen hediye artık satılamaz
    broadcast(room, { t: "dropped", d: addDrop(room.match, placed(me, gun)), by: me.id });
  },
  // İlk gelen istek silahı alır; alma ve eldekini bırakma tek adımda yapılır
  pickup(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    // bot bu arada odadan çıktıysa silah kurucuya yazılmasın
    if (!who) return;
    const d = match && match.drops.get(msg.drop);
    if (!d || !canCarry(match, who) || !near(who, d) || !sameLevel(who, d)) return send(ws, { t: "pickup_fail", ...(who.bot && { id: who.id, drop: msg.drop }) });
    match.drops.delete(d.id);
    let gun = cleanGun(msg.swap, room.settings.map);
    if (gun && !owns(who, gun.w)) gun = null; // sahip olmadığı silahı yere bırakamaz
    if (isGun(d.w)) {
      if (gun) setGun(ecoOf(room, who), slotOf(gun.w), null);
      setGun(ecoOf(room, who), slotOf(d.w), d.w);
    }
    const swap = gun ? addDrop(match, placed(who, gun)) : null;
    if (swap) takeGift(match, who.id, swap.w);
    who.got = { seq: (who.got ? who.got.seq : 0) + 1, gun: d, out: swap ? swap.w : null, side: !!msg.side };
    broadcast(room, { t: "picked", d, swap, by: who.id, seq: who.got.seq });
  },
  req(room, me, msg) {
    const match = room.match;
    if (!match || match.phase !== "buy" || !match.alive.has(me.id) || !Number.isInteger(msg.w) || msg.w > 63) return;
    if (msg.w < 0) match.requests.delete(me.id);
    else match.requests.set(me.id, msg.w);
    toTeam(room, me.team, { t: "req", id: me.id, w: msg.w });
  },
  // İlk veren alır: istek silinir, sonraki verenlerin parası gitmez
  gift(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    if (!who) return;
    const to = room.players.get(msg.to);
    if (!match || match.phase !== "buy" || !match.alive.has(who.id) || !to || to === who || to.team !== who.team || match.requests.get(to.id) !== msg.w || !isGun(msg.w) || ecoOf(room, who).money < PRICES[msg.w]) {
      return send(ws, { t: "gift_fail", ...(who.bot && { id: who.id }) });
    }
    match.requests.delete(to.id);
    who.eco.money -= PRICES[msg.w];
    const eco = ecoOf(room, to), slot = slotOf(msg.w);
    eco.money += eco.paid[slot]; // yerini aldığı, bu turda satın alınan silah iade edilir
    eco.paid[slot] = 0;
    eco.own[slot] = msg.w; // base korunur: hediyeyi satınca eski silaha dönülür
    match.gifts.push({ from: who.id, to: to.id, w: msg.w });
    toTeam(room, who.team, { t: "gift", from: who.id, to: to.id, w: msg.w, seq: (match.invSeq = Math.max((match.invSeq || 0) + 1, Date.now())) });
  },
  // hediye silah satıldı: parası alan kişiye döner
  refund(room, me, msg) {
    const match = room.match;
    if (!match || match.phase !== "buy" || !takeGift(match, me.id, msg.w, msg.to)) return;
    const giver = room.players.get(msg.to);
    if (giver) ecoOf(room, giver).money += PRICES[msg.w];
    toTeam(room, me.team, { t: "refund", from: msg.to, by: me.id, w: msg.w, seq: (match.invSeq = Math.max((match.invSeq || 0) + 1, Date.now())) });
  },
  // istemci satın alma/satıştan sonra iki yuvasını bildirir; parası yetmeyen değişiklik yazılmaz
  loadout(room, me, msg, ws) {
    const match = room.match;
    const who = actor(room, ws, msg.id);
    const buying = match && (match.phase === "buy" || (match.phase === "live" && Date.now() - match.buyEnds < 1000));
    if (!who || !buying || !match.alive.has(who.id)) return;
    const eco = ecoOf(room, who);
    for (const slot of ["primary", "sidearm"]) {
      const w = msg[slot];
      if (w === eco.own[slot] || (w !== null && !(isGun(w) && slotOf(w) === slot))) continue;
      const cost = w === null || w === eco.base[slot] ? 0 : PRICES[w];
      const money = eco.money + eco.paid[slot] - cost;
      if (money < 0) continue;
      eco.money = money;
      eco.paid[slot] = cost;
      eco.own[slot] = w;
    }
  },
  die(room, me, msg, ws) {
    const match = room.match;
    if (!match || (match.phase !== "live" && match.phase !== "end")) return;
    const who = actor(room, ws, msg.id);
    if (who) kill(room, who, msg);
  },
};

// Ölümü işler; aynı oyuncu için ikinci çağrı yok sayılır
function kill(room, who, msg) {
  const match = room.match;
  if (!match.alive.delete(who.id)) return;
  who.died = true;
  dropOnDeath(room, who, msg);
  if (match.phase !== "live") return; // tur bittikten sonra ulaşan ölüm: skor değişmez, silah yine düşer
  const killer = room.players.get(msg.by) || who;
  const stat = (id) => (match.stats[id] ||= { k: 0, d: 0, a: 0, h: 0 });
  stat(who.id).d++;
  if (killer.team !== who.team) {
    stat(killer.id).k++;
    if (msg.head) stat(killer.id).h++;
  }
  for (const id of match.damage.get(who.id) || []) {
    const helper = room.players.get(id);
    if (helper && id !== killer.id && helper.team !== who.team) stat(id).a++;
  }
  broadcast(room, { t: "kill", stats: match.stats, id: who.id, by: killer.id, name: cleanText(msg.name, 30), head: !!msg.head });
  checkWipe(room);
}

wss.on("connection", (ws, req) => {
  ws.alive = true;
  ws.rates = new Map();
  // Render gibi vekil arkasında gerçek adres bu başlıktadır
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress;
  const allowIp = (type) => {
    if (!ipRates.has(ip)) ipRates.set(ip, new Map());
    return allow(ipRates.get(ip), type);
  };
  ws.on("pong", () => { ws.alive = true; });
  // dinleyici olmazsa büyük/bozuk bir paket tüm sunucuyu düşürür
  ws.on("error", (err) => console.warn("Bağlantı hatası:", err.message));
  const onMessage = (raw) => {
    if (!allow(ws.rates, "all")) return; // bozuk paketler de sayılır
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== "object") return;

    if (msg.t === "list_rooms") {
      if (allow(ws.rates, "list_rooms")) sendRooms(ws);
      return;
    }

    if (msg.t === "set_name") {
      const name = cleanText(msg.name, 16);
      const fail = (text) => send(ws, { t: "error", code: "name", text });
      if (!name) return fail("İsim zorunlu.");
      if (!allowIp("set_name")) return fail("Çok hızlı deneme yapıldı, biraz bekle.");
      const key = nameKey(name);
      const mine = (other) => other === ws || (!!msg.token && other.token === msg.token);
      const owner = names.get(key);
      const inRoom = [...rooms.values()].some((r) => humans(r).some((p) => nameKey(p.name) === key && !mine(p.ws)));
      if (inRoom || (owner && !mine(owner))) return fail("Bu kullanıcı adı zaten alınmış.");
      if (names.get(ws.nameKey) === ws) names.delete(ws.nameKey); // eski adını bırak
      ws.nameKey = key;
      ws.token = randomUUID();
      names.set(key, ws);
      return send(ws, { t: "name_ok", name, token: ws.token });
    }

    if (msg.t === "create" || msg.t === "join") {
      const name = cleanText(msg.name, 16);
      if (!name) return send(ws, { t: "error", text: "İsim zorunlu." });
      if (!allowIp(msg.t)) return send(ws, { t: "error", text: "Çok hızlı deneme yapıldı, biraz bekle." });
      if (msg.t === "create" && rooms.size >= MAX_ROOMS) return send(ws, { t: "error", text: "Sunucu dolu, sonra tekrar dene." });
      const owner = names.get(nameKey(name));
      if (!owner || owner.token !== msg.token) return send(ws, { t: "error", code: "name", text: "Kullanıcı adını Onayla düğmesiyle yeniden onayla." });
      leave(ws);
      ws.token = msg.token;
      // harita listesi göndermeyen eski istemciler yalnızca ilk haritayı bilir
      ws.maps = Array.isArray(msg.maps) ? MAPS.filter((m) => msg.maps.includes(m)) : [MAPS[0]];
      let room;
      if (msg.t === "create") {
        const code = newCode();
        room = { code, public: msg.public !== false, hostId: 0, nextId: 1, settings: { ...DEFAULTS, map: ws.maps.includes(msg.map) ? msg.map : MAPS[0] }, players: new Map(), match: null, matchSeq: 0 };
        rooms.set(code, room);
      } else {
        room = rooms.get(String(msg.room || "").toUpperCase());
        if (!room) return send(ws, { t: "error", text: "Oda bulunamadı." });
      }
      try {
        addHuman(room, ws, name);
      } finally {
        // kurucu eklenemediyse (harita desteklenmiyor vb.) boş oda bellekte ve listede kalmasın
        if (!humans(room).length) rooms.delete(room.code);
      }
      return;
    }

    // Kapanış el sıkışması vekil arkasında saniyeler sürebilir: oda, "close" beklenmeden boşaltılır
    if (msg.t === "leave") return leave(ws);

    const room = rooms.get(ws.room);
    if (!room || !Object.hasOwn(handlers, msg.t)) return;
    if (IN_MATCH.has(msg.t)) {
      const match = room.match;
      // eski maçtan gecikmiş mesaj ya da kilitli maç
      if (!match || msg.mid !== match.id || (match.phase === "over" && msg.t !== "state")) {
        if (["drop", "pickup", "gift"].includes(msg.t)) send(ws, { t: msg.t + "_fail" });
        return;
      }
    }
    if (Object.hasOwn(LIMITS, msg.t)) {
      // kova doğrulanmış oyuncuya bağlıdır: uydurma id ile yeni kova açılamaz
      const owner = PER_ACTOR.has(msg.t) ? actor(room, ws, msg.id) : ws;
      if (!owner || !allow((owner.rates ||= new Map()), msg.t)) return;
    }
    handlers[msg.t](room, room.players.get(ws.id), msg, ws);
  };

  // tek bir bozuk mesaj tüm sunucuyu (ve bütün odaları) düşürmesin
  ws.on("message", (raw) => {
    try { onMessage(raw); } catch (err) { console.warn("Mesaj işlenemedi:", err.message); }
  });

  ws.on("close", () => {
    if (names.get(ws.nameKey) === ws) names.delete(ws.nameKey);
    leave(ws);
  });
});

// Sessizce kopan bağlantılar odada hayalet oyuncu bırakmasın
const heartbeat = setInterval(() => {
  // 30 sn boyunca sessiz kalan adresin kovaları zaten dolmuştur
  for (const [ip, buckets] of ipRates) {
    if ([...buckets.values()].every((b) => Date.now() - b.at > 30000)) ipRates.delete(ip);
  }
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 30000);
wss.on("close", () => clearInterval(heartbeat));

server.listen(PORT, () => console.log("Relay listening on", PORT));
