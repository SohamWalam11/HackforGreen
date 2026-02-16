import os
from dotenv import load_dotenv
from alpaca.data.live import StockDataStream
from alpaca.data.enums import DataFeed

load_dotenv()

API_KEY = os.getenv("ALPACA_KEY")
SECRET_KEY = os.getenv("ALPACA_SECRET")

async def trade_handler(trade):
    print(trade.symbol, trade.price, trade.timestamp)

def run():
    stream = StockDataStream(
        api_key=API_KEY,
        secret_key=SECRET_KEY,
        feed=DataFeed.IEX
    )

    stream.subscribe_trades(trade_handler, "SPY")
    stream.run()

if __name__ == "__main__":
    run()
