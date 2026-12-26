import type { APIRoute } from 'astro';
import { geoEquirectangular, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import land from 'world-atlas/land-110m.json';
import sharp from 'sharp';

// Bake the Natural Earth land mask once. The client samples the alpha
// channel for the globe, or shows the map directly without WebGL.
export const prerender = true;
export const GET: APIRoute = async () => {
  const topology = land as unknown as Topology<{ land: GeometryCollection }>;
  const projection = geoEquirectangular().scale(512 / Math.PI).translate([512, 256]);
  const d = geoPath(projection)(feature(topology, topology.objects.land));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512"><path fill="white" d="${d}"/></svg>`;
  const bytes = await sharp(Buffer.from(svg)).png({ palette: true, colours: 8 }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } });
};
