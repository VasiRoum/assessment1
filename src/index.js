const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const path = require('path');
const killPort = require('kill-port');
const { ethers } = require('ethers');

require('dotenv').config();

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3001;

const checkPort = async (port, maxPort = 65535) => {
    if (port > maxPort) {
        throw new Error("No available ports found");
    }
    try {
        await killPort(port, "tcp");
        await killPort(port, "udp");
        return port;
    } catch (err) {
        return checkPort(port + 1, maxPort);
    }
};

(async () => {
    const safePort = await checkPort(PORT);
    const getPort = (await import('get-port')).default;
    const final_port = await getPort({ port: safePort });

    console.log(`Port ${final_port} is free. Ready to start server.`);

    app.use(cors({ origin: `http://localhost:${final_port}` }));
    app.use(express.json());
    app.use(morgan('dev'));

    app.use('/api/items', require('./routes/items'));
    app.use('/api/stats', require('./routes/stats'));

    require('./config/dbHandler.js').connect();

    /**
     * @route    GET /api/blockchainApiTest
     * @desc     Reads USDC Smart Contract details from Ethereum Mainnet (name, symbol, totalSupply)
     * @author   Vasilis
     * @access   Public
     * @param    {Request}  req  - Express request object. No query parameters or body required.
     * @param    {Response} res  - Express response object.
     * @returns  {JSON}          Returns JSON object with message and data containing contract name, symbol, and formatted totalSupply.
     * @throws   {500}           Returns 500 status with error message if blockchain provider connection fails or contract interaction fails.
     *
     * @example
     * // Example request
     * curl http://localhost:{final_port}/api/blockchainApiTest | jq .
     *
     * // Example response
     * {
     *   "message": "Smart Contract Data Fetched Successfully",
     *   "data": {
     *     "contract": "USD Coin",
     *     "symbol": "USDC",
     *     "totalSupply": "1234567890.123456"
     *   }
     * }
     */
    app.get('/api/blockchainApiTest', async (req, res) => {
        try {
            // 1. Connect to Ethereum Mainnet via Infura(I already had an API key)
            // Alternatively, you could use LlamaRPC with the following code:
            // const provider = new ethers.JsonRpcProvider('https://eth.llamarpc.com');
            const provider = new ethers.JsonRpcProvider(`https://mainnet.infura.io/v3/${process.env.INFURA_KEY}`);

            // 2. Define the USDC Contract Address (Mainnet) and minimal ABI
            const usdcAddress = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
            const abi = [
                "function name() view returns (string)",
                "function symbol() view returns (string)",
                "function totalSupply() view returns (uint256)"
            ];

            // 3. Create the Contract instance
            const contract = new ethers.Contract(usdcAddress, abi, provider);

            // 4. Fetch Data (Smart Contract Interaction)
            const name = await contract.name();
            const symbol = await contract.symbol();
            const totalSupply = await contract.totalSupply();

            // USDC has 6 decimals, taken from the 'Other Info' section on Etherscan
            const formattedSupply = ethers.formatUnits(totalSupply, 6);

            // 5. Return response
            res.status(200).json({
                message: "Smart Contract Data Fetched Successfully",
                data: {
                    contract: name,
                    symbol: symbol,
                    totalSupply: formattedSupply
                }
            });

        } catch (error) {
            // You can see the error if you use this provider in line 71
            // const provider = new ethers.JsonRpcProvider('https://cloudflare-eth.com');
            res.status(500).json({ error: "Failed to fetch blockchain data", details: error.message });
        }
    });

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
        app.use(express.static('client/build'));
        app.get('*', (req, res) => {
            res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html'));
        });
    }

    // Start server
    app.listen(final_port, () => {
        console.log(`Backend running on http://localhost:${final_port}`);
    });
})();