import pathway as pw
from simulator import generate_market_data
from greeks import delta, gamma
from alerts import risk_alert

from alpaca_stream import stream_table

data = generate_market_data()

table = pw.debug.table_from_pandas(data)

pipeline = table.select(
    timestamp=pw.this.timestamp,
    symbol=pw.this.symbol,
    price=pw.this.price,
    delta=pw.apply(delta, pw.this.price),
    gamma=pw.apply(gamma, pw.this.price),
)

alerts = pipeline.select(
    *pw.this,
    alert=pw.apply(risk_alert, pw.this.delta, pw.this.gamma)
)
market = stream_table

pw.debug.compute_and_print(alerts)

