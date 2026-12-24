import argparse

from app.core.config import db_path

from . import reset

parser = argparse.ArgumentParser(description="Reset the database to the sample data.")
parser.add_argument(
    "--scale", type=int, help="also add this many extra records of each kind"
)
args = parser.parse_args()
reset(args.scale)
print(f"Sample data loaded into {db_path()}")
