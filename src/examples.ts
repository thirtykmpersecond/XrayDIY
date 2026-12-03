/** 内置示例：走 importConfig 导入，保证与真实配置走同一条解析链路 */

export const CLIENT_EXAMPLE = {
  log: { loglevel: 'warning' },
  inbounds: [
    {
      tag: 'socks-in',
      listen: '127.0.0.1',
      port: 10808,
      protocol: 'socks',
      settings: { udp: true, auth: 'noauth' },
    },
  ],
  outbounds: [
    {
      tag: 'vless-proxy',
      protocol: 'vless',
      settings: {
        vnext: [
          {
            address: 'your-server.example.com',
            port: 33433,
            users: [
              { id: '00000000-0000-4000-8000-000000000000', flow: 'xtls-rprx-vision', encryption: 'none' },
            ],
          },
        ],
      },
      streamSettings: {
        network: 'tcp',
        security: 'reality',
        realitySettings: {
          serverName: 'www.microsoft.com',
          publicKey: '替换为 xray x25519 输出的 Password(PublicKey)',
          shortId: '0123abcd',
          fingerprint: 'chrome',
        },
      },
    },
    {
      tag: 'direct',
      protocol: 'freedom',
      settings: { domainStrategy: 'AsIs' },
    },
  ],
  routing: {
    rules: [
      {
        type: 'field',
        inboundTag: ['socks-in'],
        domain: ['geosite:google', 'geosite:telegram'],
        outboundTag: 'vless-proxy',
      },
      { type: 'field', inboundTag: ['socks-in'], outboundTag: 'direct' },
    ],
  },
};

export const SERVER_EXAMPLE = {
  log: {
    loglevel: 'warning',
  },
  inbounds: [
    {
      listen: '0.0.0.0',
      port: 443,
      protocol: 'vless',
      tag: 'vless-in',
      settings: {
        clients: [
          { id: '00000000-0000-4000-8000-000000000000', flow: 'xtls-rprx-vision', email: 'user@example' },
        ],
        decryption: 'none',
      },
      streamSettings: {
        network: 'tcp',
        security: 'reality',
        realitySettings: {
          dest: 'www.example.com:443',
          serverNames: ['www.example.com'],
          privateKey: '替换为 xray x25519 输出的 PrivateKey',
          shortIds: ['0123abcd'],
        },
      },
    },
  ],
  outbounds: [{ protocol: 'freedom', tag: 'direct' }],
  routing: {
    rules: [{ type: 'field', inboundTag: ['vless-in'], outboundTag: 'direct' }],
  },
};
