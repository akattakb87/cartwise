/** @type {import('next').NextConfig} */
export default {
  output: 'standalone', // self-contained server for Docker / EC2
  serverExternalPackages: ['pg'],
};
