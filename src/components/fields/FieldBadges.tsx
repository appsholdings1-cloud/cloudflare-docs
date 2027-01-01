const FieldBadges = ({ badges }: { badges: string[] }) => {
	return (
		<ul className="m-0 inline-flex list-none items-center gap-2 p-0 text-xs">
			{badges.map((badge) => (
				<li key={badge}>
					{/* Same classes as the default small ui/badge, which is Astro-only */}
					<span className="bg-accent text-muted-foreground inline-flex items-center rounded-full px-2 py-0.5 text-xs leading-none font-medium whitespace-nowrap">
						{badge}
					</span>
				</li>
			))}
		</ul>
	);
};

export default FieldBadges;
