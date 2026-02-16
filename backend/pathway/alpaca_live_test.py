import os
from dotenv import load_dotenv

from alpaca.data.live.stock import StockDataStream
from alpaca.data.enums import DataFeed

load_dotenv()

API_KEY = os.getenv("ALPACA_KEY")
API_SECRET = os.getenv("ALPACA_SECRET")

print("Loaded key:", API_KEY[:6])

async def trade_handler(data):
    print("TRADE:", data.symbol, data.price, data.timestamp)

stream = StockDataStream(
    api_key=API_KEY,
    secret_key=API_SECRET,
    feed=DataFeed.IEX
)

stream.subscribe_trades(trade_handler, "AAPL")

stream.run()
