"""Small demo project: boiler + main run + three radiator branches."""

from __future__ import annotations

from ..core import Network, Node, NodeKind, Project, Segment


def demo_project() -> Project:
    net = Network()
    T, J, S = NodeKind.TERMINAL, NodeKind.JUNCTION, NodeKind.SOURCE
    net.add_node(Node("BOILER", 0, 0, 0, S, name="Boiler", source_dp_pa=8000))
    net.add_node(Node("J1", 5000, 0, 0, J))
    net.add_node(Node("J2", 9000, 0, 0, J))
    net.add_node(Node("J3", 13000, 0, 0, J))
    net.add_node(Node("R1", 5000, 3000, 0, T, name="Radiator 1", demand_w=1200, dp_fixed_pa=3000))
    net.add_node(Node("R2", 9000, -3000, 0, T, name="Radiator 2", demand_w=1800, dp_fixed_pa=3000))
    net.add_node(Node("R3", 13000, 3000, 0, T, name="Radiator 3", demand_w=900, dp_fixed_pa=3000))
    for sid, a, b in [("P1", "BOILER", "J1"), ("P2", "J1", "J2"), ("P3", "J2", "J3"),
                      ("P4", "J1", "R1"), ("P5", "J2", "R2"), ("P6", "J3", "R3")]:
        net.add_segment(Segment(sid, a, b, material="copper"))
    return Project(name="Demo heating network", supply_temp_c=70, return_temp_c=55, network=net)
