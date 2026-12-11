-- Course-grain enrollment rollup providing raw counts per enrollment status.
SELECT
    c.ID AS CourseID,
    c.CourseKey,
    c.Name AS CourseName,
    c.StartDate,
    YEAR(c.StartDate) AS CourseYear,
    c.DurationWeeks,
    COUNT(ce.ID) AS TotalEnrollments,
    SUM(CASE WHEN ce.Status = 'Completed' THEN 1 ELSE 0 END) AS CompletedCount,
    SUM(CASE WHEN ce.Status = 'InProgress' THEN 1 ELSE 0 END) AS InProgressCount,
    SUM(CASE WHEN ce.Status = 'Dropped' THEN 1 ELSE 0 END) AS DroppedCount
FROM [morecheese_learning].[vwCourses] c
LEFT JOIN [morecheese_learning].[vwCourseEnrollments] ce
    ON ce.CourseID = c.ID
GROUP BY
    c.ID,
    c.CourseKey,
    c.Name,
    c.StartDate,
    c.DurationWeeks
